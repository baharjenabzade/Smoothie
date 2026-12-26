package server

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"smoothie/backend-go/internal/config"
	"smoothie/backend-go/internal/leveltest"
)

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func testServer(t *testing.T) *Server {
	t.Helper()
	u, _ := url.Parse("http://127.0.0.1:8010")
	b, e := leveltest.New()
	if e != nil {
		t.Fatal(e)
	}
	s := New(config.Config{LegacyURL: u, CookieName: "smoothie_session", PriceCurrency: "IRT", PriceMonthly: 99000, PriceYearly: 790000, GoogleClientID: "example", AIConfigured: true, FreeLimits: map[string]int{"text_evaluation": 5}, CORSOrigins: map[string]bool{"http://localhost:3000": true}}, b)
	s.proxy.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
		t.Errorf("unexpected proxy: %s %s", r.Method, r.URL.Path)
		return nil, errors.New("unexpected")
	})
	return s
}
func request(s *Server, method, path, body string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	s.ServeHTTP(w, r)
	return w
}
func TestPublicNativeRoutes(t *testing.T) {
	s := testServer(t)
	for _, path := range []string{"/api/health", "/api/plans", "/api/auth/providers", "/api/level-test"} {
		w := request(s, "GET", path, "")
		if w.Code != 200 || w.Header().Get("X-Smoothie-Backend") != "go" || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s: %d %v", path, w.Code, w.Header())
		}
		var m map[string]any
		if e := json.Unmarshal(w.Body.Bytes(), &m); e != nil {
			t.Fatal(e)
		}
		switch path {
		case "/api/health":
			if m["status"] != "ok" || m["ai_configured"] != true {
				t.Fatal(m)
			}
		case "/api/plans":
			if m["monthly"] != float64(99000) || m["currency"] != "IRT" {
				t.Fatal(m)
			}
		case "/api/auth/providers":
			if m["google_client_id"] != "example" || m["password_reset"] != true {
				t.Fatal(m)
			}
		case "/api/level-test":
			if len(m["questions"].([]any)) != 20 || strings.Contains(w.Body.String(), `"answer":`) {
				t.Fatal("invalid public bank")
			}
		}
	}
}
func TestGuestGradeAndValidation(t *testing.T) {
	s := testServer(t)
	w := request(s, "POST", "/api/level-test/grade", `{"answers":{"a2-g1":"works"}}`)
	var result leveltest.Result
	if e := json.Unmarshal(w.Body.Bytes(), &result); e != nil || w.Code != 200 || result.Correct != 1 || result.Total != 20 || result.Saved {
		t.Fatalf("%d %s", w.Code, w.Body.String())
	}
	for _, body := range []string{`{}`, `{"answers":null}`, `{"answers":{"a2-g1":null}}`, `{"answers":{"a2-g1":42}}`, `{"answers":{}} {}`} {
		w := request(s, "POST", "/api/level-test/grade", body)
		if w.Code != 422 {
			t.Fatalf("expected 422, got %d for %s", w.Code, body)
		}
	}
}
func TestGuestRateLimit(t *testing.T) {
	s := testServer(t)
	for i := 0; i < 30; i++ {
		if w := request(s, "POST", "/api/level-test/grade", `{"answers":{}}`); w.Code != 200 {
			t.Fatal(i, w.Code)
		}
	}
	w := request(s, "POST", "/api/level-test/grade", `{"answers":{}}`)
	if w.Code != 429 || w.Header().Get("Retry-After") == "" {
		t.Fatal(w.Code, w.Body.String())
	}
}
func TestLogoutCookie(t *testing.T) {
	s := testServer(t)
	w := request(s, "POST", "/api/auth/logout", "")
	if w.Code != 204 || w.Body.Len() != 0 {
		t.Fatal(w.Code, w.Body.String())
	}
	c := w.Result().Cookies()
	if len(c) != 1 || c[0].Name != "smoothie_session" || c[0].MaxAge != -1 || c[0].Path != "/" {
		t.Fatal("incorrect cookie clearing")
	}
}
func TestProxyPreservesContract(t *testing.T) {
	s := testServer(t)
	s.proxy.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
		body, _ := io.ReadAll(r.Body)
		if r.URL.Host != "127.0.0.1:8010" || r.URL.Path != "/api/vocabulary/suggestions" || r.URL.RawQuery != "q=word" || r.Method != "POST" || r.Header.Get("Cookie") != "smoothie_session=abc" || string(body) != `{"q":"word"}` || r.Header.Get("X-Forwarded-For") == "evil" {
			t.Fatalf("proxy lost request contract: %s %s", r.Method, r.URL.Path)
		}
		return &http.Response{StatusCode: 201, Header: http.Header{"Content-Type": {"application/json"}, "Set-Cookie": {"smoothie_session=new; Path=/"}, "Access-Control-Allow-Origin": {"http://untrusted.invalid"}}, Body: io.NopCloser(strings.NewReader(`{"ok":true}`)), ContentLength: -1}, nil
	})
	w := httptest.NewRecorder()
	r := httptest.NewRequest("POST", "/api/vocabulary/suggestions?q=word", strings.NewReader(`{"q":"word"}`))
	r.Header.Set("Cookie", "smoothie_session=abc")
	r.Header.Set("Origin", "http://localhost:3000")
	r.Header.Set("X-Forwarded-For", "evil")
	s.ServeHTTP(w, r)
	if w.Code != 201 || w.Body.String() != `{"ok":true}` || w.Header().Get("X-Smoothie-Backend") != "fastapi" || len(w.Header().Values("X-Smoothie-Backend")) != 1 || w.Header().Get("Set-Cookie") == "" || w.Header().Get("Access-Control-Allow-Origin") != "http://localhost:3000" {
		t.Fatalf("unexpected proxy response %d %v %s", w.Code, w.Header(), w.Body.String())
	}
}
func TestAuthenticatedGradeDelegates(t *testing.T) {
	s := testServer(t)
	called := false
	s.proxy.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
		called = true
		return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(`{"saved":true}`)), ContentLength: -1}, nil
	})
	r := httptest.NewRequest("POST", "/api/level-test/grade", strings.NewReader(`{"answers":{}}`))
	r.AddCookie(&http.Cookie{Name: "smoothie_session", Value: "abc"})
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if !called || w.Header().Get("X-Smoothie-Backend") != "fastapi" || w.Code != 200 {
		t.Fatal("authenticated grade did not delegate")
	}
}
func TestCORSAndUnavailable(t *testing.T) {
	s := testServer(t)
	for _, tc := range []struct {
		origin string
		status int
	}{{"http://localhost:3000", 200}, {"http://attacker.invalid", 400}} {
		r := httptest.NewRequest("OPTIONS", "/api/vocabulary/suggest", nil)
		r.Header.Set("Origin", tc.origin)
		r.Header.Set("Access-Control-Request-Method", "POST")
		r.Header.Set("Access-Control-Request-Headers", "content-type")
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Fatal(w.Code)
		}
		if tc.status == 200 && w.Header().Get("Access-Control-Allow-Credentials") != "true" {
			t.Fatal("missing credentials header")
		}
		if tc.status == 400 && w.Header().Get("Access-Control-Allow-Origin") != "" {
			t.Fatal("untrusted origin allowed")
		}
	}
	s.proxy.Transport = transportFunc(func(*http.Request) (*http.Response, error) { return nil, errors.New("closed") })
	w := request(s, "GET", "/api/auth/me", "")
	if w.Code != 502 || !strings.Contains(w.Body.String(), "backend_unavailable") {
		t.Fatal(w.Code, w.Body.String())
	}
}
