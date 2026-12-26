package config

import (
	"bufio"
	"encoding/json"
	"fmt"
	"math"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
)

// Config is deliberately limited to the public API configuration that has been ported.
// The legacy backend still owns secrets, database access and authenticated operations.
type Config struct {
	Address           string
	LegacyURL         *url.URL
	CookieName        string
	AIConfigured      bool
	GoogleClientID    string
	PriceCurrency     string
	PriceMonthly      float64
	PriceYearly       float64
	PaymentsConnected bool
	FreeLimits        map[string]int
	CORSOrigins       map[string]bool
}

// Load reads the existing backend's development configuration without copying secrets.
// Environment variables override the file, as in the original Python service.
func Load(path string) (Config, error) {
	values, err := readDotenv(path)
	if err != nil {
		return Config{}, err
	}
	return fromValues(func(key, fallback string) string {
		if v, ok := os.LookupEnv(key); ok {
			return v
		}
		if v, ok := values[key]; ok {
			return v
		}
		return fallback
	})
}

func readDotenv(path string) (map[string]string, error) {
	values := map[string]string{}
	f, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open backend config: %w", err)
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(strings.TrimPrefix(scanner.Text(), "\uFEFF"))
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k, v = strings.ToUpper(strings.TrimSpace(k)), strings.TrimSpace(v)
		if strings.HasPrefix(v, "\"") && strings.HasSuffix(v, "\"") {
			decoded, e := strconv.Unquote(v)
			if e != nil {
				return nil, fmt.Errorf("invalid quoted config value for %s", k)
			}
			v = decoded
		} else if strings.HasPrefix(v, "'") && strings.HasSuffix(v, "'") {
			v = v[1 : len(v)-1]
		} else if i := strings.Index(v, " #"); i >= 0 {
			v = strings.TrimSpace(v[:i])
		}
		values[k] = v
	}
	return values, scanner.Err()
}

type lookup func(string, string) string

func fromValues(get lookup) (Config, error) {
	// This transitional gateway is intended only for localhost. Never publish it as production.
	env := get("ENVIRONMENT", "development")
	if env != "development" && env != "test" {
		return Config{}, fmt.Errorf("Go migration server supports development/test only")
	}
	addr := get("SMOOTHIE_GO_LISTEN", "127.0.0.1:8020")
	host, port, err := net.SplitHostPort(addr)
	if err != nil || !loopback(host) || !validPort(port) {
		return Config{}, fmt.Errorf("SMOOTHIE_GO_LISTEN must be a loopback host and valid port")
	}
	legacy, err := url.Parse(get("SMOOTHIE_LEGACY_API", "http://127.0.0.1:8010"))
	if err != nil || legacy.Scheme != "http" || !loopback(legacy.Hostname()) || !validPort(legacy.Port()) || legacy.User != nil || (legacy.Path != "" && legacy.Path != "/") || legacy.RawQuery != "" || legacy.Fragment != "" || legacy.Port() == port {
		return Config{}, fmt.Errorf("SMOOTHIE_LEGACY_API must be a different loopback HTTP origin with an explicit port")
	}
	legacy.Path = ""
	cookie := get("COOKIE_NAME", "smoothie_session")
	if cookie == "" || strings.ContainsAny(cookie, " \t\r\n;=,") {
		return Config{}, fmt.Errorf("invalid COOKIE_NAME")
	}
	cfg := Config{Address: addr, LegacyURL: legacy, CookieName: cookie,
		AIConfigured: get("GEMINI_API_KEY", "") != "", GoogleClientID: get("GOOGLE_CLIENT_ID", ""),
		PriceCurrency: get("PRICE_CURRENCY", "IRT"), PaymentsConnected: get("PAYMENTS_PROVIDER", "none") == "zarinpal" && get("ZARINPAL_MERCHANT_ID", "") != "",
		FreeLimits: map[string]int{}, CORSOrigins: map[string]bool{},
	}
	for _, item := range []struct {
		key, fallback string
		dst           *float64
	}{{"PRICE_MONTHLY", "99000", &cfg.PriceMonthly}, {"PRICE_YEARLY", "790000", &cfg.PriceYearly}} {
		value, e := strconv.ParseFloat(get(item.key, item.fallback), 64)
		if e != nil || math.IsNaN(value) || math.IsInf(value, 0) || value < 0 {
			return Config{}, fmt.Errorf("invalid %s", item.key)
		}
		*item.dst = value
	}
	for _, item := range []struct{ name, key, fallback string }{
		{"text_evaluation", "FREE_TEXT_EVALUATIONS_PER_DAY", "5"}, {"voice_evaluation", "FREE_VOICE_EVALUATIONS_PER_DAY", "1"},
		{"story_adapt", "FREE_STORY_ADAPTATIONS_PER_DAY", "2"}, {"sample_answer", "FREE_SAMPLE_ANSWERS_PER_DAY", "3"},
		{"vocab_generate", "FREE_VOCAB_GENERATIONS_PER_DAY", "2"}, {"dictionary_ai", "FREE_DICTIONARY_AI_PER_DAY", "10"}, {"writing_evaluation", "FREE_WRITING_EVALUATIONS_PER_DAY", "2"},
	} {
		value, e := strconv.Atoi(get(item.key, item.fallback))
		if e != nil || value < 0 {
			return Config{}, fmt.Errorf("invalid %s", item.key)
		}
		cfg.FreeLimits[item.name] = value
	}
	var origins []string
	if err := json.Unmarshal([]byte(get("CORS_ORIGINS", `["http://localhost:5173"]`)), &origins); err != nil {
		return Config{}, fmt.Errorf("CORS_ORIGINS must be a JSON string array")
	}
	for _, origin := range origins {
		u, e := url.Parse(origin)
		if e != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
			return Config{}, fmt.Errorf("invalid CORS origin")
		}
		cfg.CORSOrigins[origin] = true
	}
	return cfg, nil
}
func loopback(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
func validPort(port string) bool {
	n, err := strconv.Atoi(port)
	return err == nil && n > 0 && n <= 65535
}
