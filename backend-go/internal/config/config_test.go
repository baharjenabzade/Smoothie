package config

import (
	"os"
	"path/filepath"
	"testing"
)

func lookupFrom(values map[string]string) lookup {
	return func(k, d string) string {
		if v, ok := values[k]; ok {
			return v
		}
		return d
	}
}
func TestDefaultsAndOverrides(t *testing.T) {
	cfg, e := fromValues(lookupFrom(map[string]string{"GOOGLE_CLIENT_ID": "example.apps.googleusercontent.com", "FREE_TEXT_EVALUATIONS_PER_DAY": "8", "PRICE_MONTHLY": "42.5", "CORS_ORIGINS": `["http://localhost:3000","http://localhost:5173"]`}))
	if e != nil {
		t.Fatal(e)
	}
	if cfg.Address != "127.0.0.1:8020" || cfg.LegacyURL.Port() != "8010" || cfg.FreeLimits["text_evaluation"] != 8 || cfg.FreeLimits["writing_evaluation"] != 2 || cfg.PriceMonthly != 42.5 || !cfg.CORSOrigins["http://localhost:3000"] || cfg.GoogleClientID == "" {
		t.Fatal("wrong config")
	}
}
func TestRejectUnsafeConfiguration(t *testing.T) {
	for _, v := range []map[string]string{{"ENVIRONMENT": "production"}, {"SMOOTHIE_GO_LISTEN": "0.0.0.0:8020"}, {"SMOOTHIE_LEGACY_API": "http://example.com:8010"}, {"SMOOTHIE_LEGACY_API": "http://localhost:8020"}, {"CORS_ORIGINS": "bad"}, {"PRICE_MONTHLY": "NaN"}, {"COOKIE_NAME": "x\nSet-Cookie"}} {
		if _, e := fromValues(lookupFrom(v)); e == nil {
			t.Fatalf("accepted invalid settings %v", v)
		}
	}
}
func TestDotenv(t *testing.T) {
	p := filepath.Join(t.TempDir(), ".env")
	if e := os.WriteFile(p, []byte("\xef\xbb\xbf# comment\nGOOGLE_CLIENT_ID='example'\nPRICE_MONTHLY=12 # comment\nCORS_ORIGINS=[\"http://localhost:3000\"]\n"), 0600); e != nil {
		t.Fatal(e)
	}
	v, e := readDotenv(p)
	if e != nil || v["GOOGLE_CLIENT_ID"] != "example" || v["PRICE_MONTHLY"] != "12" || v["CORS_ORIGINS"] != `["http://localhost:3000"]` {
		t.Fatal("invalid dotenv parsing", e)
	}
}
