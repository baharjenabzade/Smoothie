package server

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"strconv"
	"strings"
	"sync"
	"time"

	"smoothie/backend-go/internal/config"
	"smoothie/backend-go/internal/leveltest"
)

// Server is the migration boundary. A route is native only if it appears in the
// explicit dispatch below. Everything else remains on FastAPI, including all
// authenticated reads/writes, file uploads, AI operations and WebSocket upgrades.
type Server struct {
	cfg     config.Config
	bank    *leveltest.Bank
	proxy   *httputil.ReverseProxy
	limiter *limiter
}

func New(cfg config.Config, bank *leveltest.Bank) *Server {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil // the legacy API is deliberately loopback-only
	proxy := &httputil.ReverseProxy{
		Transport: transport,
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(cfg.LegacyURL)
			// Preserve the request's host, cookies and body, as the original Vite dev proxy does.
			r.Out.Host = r.In.Host
			r.SetXForwarded() // discard client-supplied forwarding headers
		},
		ModifyResponse: func(r *http.Response) error {
			// CORS is managed by this gateway, avoiding duplicate credential/origin headers.
			for name := range r.Header {
				if strings.HasPrefix(strings.ToLower(name), "access-control-") {
					r.Header.Del(name)
				}
			}
			r.Header.Set("X-Smoothie-Backend", "fastapi")
			return nil
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			// No IDs, tokens, request contents or secrets in error logs.
			log.Print("legacy backend unavailable")
			w.Header().Set("X-Smoothie-Backend", "fastapi")
			apiError(w, http.StatusBadGateway, "backend_unavailable", "The existing backend is unavailable. Try again shortly.", nil)
		},
	}
	return &Server{cfg: cfg, bank: bank, proxy: proxy, limiter: newLimiter()}
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !strings.HasPrefix(r.URL.Path, "/api/") && r.URL.Path != "/api" {
		apiError(w, http.StatusNotFound, "not_found", "Not found.", nil)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
	if s.cors(w, r) {
		return
	}
	key := r.Method + " " + r.URL.Path
	w.Header().Set("X-Smoothie-Backend", "go")
	switch key {
	case "GET /api/health":
		writeJSON(w, 200, map[string]any{"status": "ok", "ai_configured": s.cfg.AIConfigured})
	case "GET /api/auth/providers":
		var google any
		if s.cfg.GoogleClientID != "" {
			google = s.cfg.GoogleClientID
		}
		// In development, password-reset links go to the legacy service log if no mail is configured.
		writeJSON(w, 200, map[string]any{"google_client_id": google, "password_reset": true})
	case "GET /api/plans":
		writeJSON(w, 200, map[string]any{"currency": s.cfg.PriceCurrency, "monthly": s.cfg.PriceMonthly, "yearly": s.cfg.PriceYearly, "free_limits": s.cfg.FreeLimits, "payments_connected": s.cfg.PaymentsConnected})
	case "GET /api/level-test":
		writeJSON(w, 200, map[string]any{"questions": s.bank.Public()})
	case "POST /api/auth/logout":
		http.SetCookie(w, &http.Cookie{Name: s.cfg.CookieName, Value: "", Path: "/", MaxAge: -1, Expires: time.Unix(1, 0).UTC(), SameSite: http.SameSiteLaxMode})
		w.WriteHeader(http.StatusNoContent)
	case "POST /api/level-test/grade":
		// A cookie may identify an account; Python still owns authentication, saving
		// results and rate limits for those requests. Do not silently drop saved results.
		if c, e := r.Cookie(s.cfg.CookieName); e == nil && c.Value != "" {
			s.forward(w, r)
			return
		}
		s.gradeGuest(w, r)
	default:
		s.forward(w, r)
	}
}

func (s *Server) forward(w http.ResponseWriter, r *http.Request) {
	// ReverseProxy sets the implementation header on the upstream response or error.
	w.Header().Del("X-Smoothie-Backend")
	s.proxy.ServeHTTP(w, r)
}

func (s *Server) cors(w http.ResponseWriter, r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return false
	}
	w.Header().Add("Vary", "Origin")
	allowed := s.cfg.CORSOrigins[origin]
	if allowed {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
	}
	method := r.Header.Get("Access-Control-Request-Method")
	if r.Method != http.MethodOptions || method == "" {
		return false
	}
	w.Header().Add("Vary", "Access-Control-Request-Method")
	w.Header().Add("Vary", "Access-Control-Request-Headers")
	const methods = "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS"
	validMethod := false
	for _, m := range strings.Split(methods, ", ") {
		if m == method {
			validMethod = true
		}
	}
	if !allowed || !validMethod {
		apiError(w, 400, "cors_not_allowed", "CORS preflight not allowed.", nil)
		return true
	}
	w.Header().Set("Access-Control-Allow-Methods", methods)
	if headers := r.Header.Get("Access-Control-Request-Headers"); headers != "" {
		w.Header().Set("Access-Control-Allow-Headers", headers)
	}
	w.Header().Set("Access-Control-Max-Age", "600")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
	return true
}

func (s *Server) gradeGuest(w http.ResponseWriter, r *http.Request) {
	var payload struct {
		Answers map[string]*string `json:"answers"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64*1024)
	d := json.NewDecoder(r.Body)
	if e := d.Decode(&payload); e != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(e, &tooLarge) {
			apiError(w, 413, "payload_too_large", "Request is too large.", nil)
			return
		}
		validation(w, "answers", "Invalid value")
		return
	}
	var extra any
	if e := d.Decode(&extra); e != io.EOF {
		validation(w, "answers", "Invalid value")
		return
	}
	if payload.Answers == nil {
		validation(w, "answers", "Field required")
		return
	}
	if len(payload.Answers) > 40 {
		validation(w, "answers", "Dictionary should have at most 40 items")
		return
	}
	answers := make(map[string]string, len(payload.Answers))
	for k, v := range payload.Answers {
		if v == nil {
			validation(w, "answers", "Input should be a valid string")
			return
		}
		answers[k] = *v
	}
	host, _, e := net.SplitHostPort(r.RemoteAddr)
	if e != nil {
		host = r.RemoteAddr
	}
	if wait := s.limiter.check(host, time.Now()); wait > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(wait))
		apiError(w, 429, "rate_limited", "Too many requests. Try again shortly.", map[string]any{"retry_after": wait})
		return
	}
	writeJSON(w, 200, s.bank.Grade(answers))
}

func validation(w http.ResponseWriter, field, message string) {
	apiError(w, 422, "validation_error", "Check the highlighted fields.", map[string]any{"fields": map[string]string{field: message}})
}
func apiError(w http.ResponseWriter, status int, code, message string, extra map[string]any) {
	detail := map[string]any{"code": code, "message": message}
	for k, v := range extra {
		detail[k] = v
	}
	writeJSON(w, status, map[string]any{"detail": detail})
}
func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

// Single-process, bounded sliding-window rate limiter matching the original
// 30 guest placement submissions per 600 seconds. Local development only.
type limiter struct {
	mu        sync.Mutex
	hits      map[string][]time.Time
	lastSweep time.Time
}

func newLimiter() *limiter { return &limiter{hits: map[string][]time.Time{}} }
func (l *limiter) check(key string, now time.Time) int {
	l.mu.Lock()
	defer l.mu.Unlock()
	cutoff := now.Add(-600 * time.Second)
	if now.Sub(l.lastSweep) > time.Minute {
		for k, h := range l.hits {
			if len(h) == 0 || h[len(h)-1].Before(cutoff) {
				delete(l.hits, k)
			}
		}
		l.lastSweep = now
	}
	h := l.hits[key]
	for len(h) > 0 && h[0].Before(cutoff) {
		h = h[1:]
	}
	if len(h) >= 30 {
		l.hits[key] = h
		return int(h[0].Add(600*time.Second).Sub(now).Seconds()) + 1
	}
	if len(l.hits) >= 4096 && len(h) == 0 {
		return 60
	}
	l.hits[key] = append(h, now)
	return 0
}
