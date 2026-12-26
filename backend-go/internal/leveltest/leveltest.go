package leveltest

import (
	_ "embed"
	"encoding/json"
	"fmt"
)

//go:embed questions.json
var data []byte

type Question struct {
	ID      string   `json:"id"`
	Level   string   `json:"level"`
	Skill   string   `json:"skill"`
	Passage string   `json:"passage,omitempty"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}
type privateQuestion struct {
	Question
	Answer string `json:"answer"`
}
type Bank struct{ questions []privateQuestion }

func New() (*Bank, error) {
	var questions []privateQuestion
	if err := json.Unmarshal(data, &questions); err != nil {
		return nil, fmt.Errorf("invalid placement test bank: %w", err)
	}
	if len(questions) != 20 {
		return nil, fmt.Errorf("expected 20 placement questions")
	}
	ids := map[string]bool{}
	for _, q := range questions {
		found := false
		for _, option := range q.Options {
			if option == q.Answer {
				found = true
			}
		}
		if q.ID == "" || ids[q.ID] || q.Skill == "" || q.Prompt == "" || !found {
			return nil, fmt.Errorf("invalid placement question")
		}
		ids[q.ID] = true
	}
	return &Bank{questions: questions}, nil
}
func (b *Bank) Public() []Question {
	out := make([]Question, 0, len(b.questions))
	for _, q := range b.questions {
		public := q.Question
		public.Options = append([]string(nil), q.Options...)
		out = append(out, public)
	}
	return out
}

type SkillScore struct {
	Correct int `json:"correct"`
	Total   int `json:"total"`
}
type Result struct {
	Correct  int                   `json:"correct"`
	Total    int                   `json:"total"`
	Level    string                `json:"level"`
	BandLow  float64               `json:"band_low"`
	BandHigh float64               `json:"band_high"`
	Skills   map[string]SkillScore `json:"skills"`
	Saved    bool                  `json:"saved"`
}

func (b *Bank) Grade(answers map[string]string) Result {
	result := Result{Total: len(b.questions), Skills: map[string]SkillScore{}}
	for _, q := range b.questions {
		s := result.Skills[q.Skill]
		s.Total++
		if answers[q.ID] == q.Answer {
			result.Correct++
			s.Correct++
		}
		result.Skills[q.Skill] = s
	}
	for _, lv := range []struct {
		top       int
		name      string
		low, high float64
	}{{4, "A1", 2.5, 3}, {8, "A2", 3, 4}, {12, "B1", 4, 5}, {16, "B2", 5.5, 6.5}, {20, "C1", 7, 8}} {
		if result.Correct <= lv.top {
			result.Level = lv.name
			result.BandLow = lv.low
			result.BandHigh = lv.high
			break
		}
	}
	return result
}
