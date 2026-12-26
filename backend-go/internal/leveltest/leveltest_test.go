package leveltest

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestPlacementGradeBoundaries(t *testing.T) {
	b, e := New()
	if e != nil {
		t.Fatal(e)
	}
	for _, tc := range []struct {
		n         int
		level     string
		low, high float64
	}{{0, "A1", 2.5, 3}, {4, "A1", 2.5, 3}, {5, "A2", 3, 4}, {8, "A2", 3, 4}, {9, "B1", 4, 5}, {12, "B1", 4, 5}, {13, "B2", 5.5, 6.5}, {16, "B2", 5.5, 6.5}, {17, "C1", 7, 8}, {20, "C1", 7, 8}} {
		answers := map[string]string{}
		for _, q := range b.questions[:tc.n] {
			answers[q.ID] = q.Answer
		}
		r := b.Grade(answers)
		if r.Correct != tc.n || r.Total != 20 || r.Level != tc.level || r.BandLow != tc.low || r.BandHigh != tc.high || r.Saved {
			t.Fatalf("score %d: %+v", tc.n, r)
		}
		sum := 0
		tot := 0
		for _, s := range r.Skills {
			sum += s.Correct
			tot += s.Total
		}
		if sum != tc.n || tot != 20 {
			t.Fatal("skill totals incorrect")
		}
	}
}
func TestPublicQuestionsHideAnswers(t *testing.T) {
	b, e := New()
	if e != nil {
		t.Fatal(e)
	}
	raw, e := json.Marshal(b.Public())
	if e != nil {
		t.Fatal(e)
	}
	if strings.Contains(string(raw), `"answer":`) {
		t.Fatal("answers exposed")
	}
	if len(b.Public()) != 20 {
		t.Fatal("unexpected number of questions")
	}
	q := b.Public()
	q[0].Options[0] = "changed"
	if b.Public()[0].Options[0] == "changed" {
		t.Fatal("mutable bank")
	}
}
