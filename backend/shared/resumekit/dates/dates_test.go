package dates

import "testing"

func TestMonthNumberAndPresentWords(t *testing.T) {
	t.Parallel()
	months := map[string]int{
		"Jan": 1, "enero": 1, "Jänner": 1, "gennaio": 1, "يناير": 1, "كانون الثاني": 1,
		"févr.": 2, "fevereiro": 2, "شباط": 2,
		"März": 3, "maart": 3, "mrt": 3, "آذار": 3,
		"mai": 5, "mei": 5, "maggio": 5,
		"août": 8, "agosto": 8, "آب": 8,
		"Sept.": 9, "setembro": 9, "أيلول": 9,
		"Okt": 10, "outubro": 10, "ottobre": 10, "تشرين الأول": 10,
		"déc": 12, "Dezember": 12, "dic": 12, "ديسمبر": 12,
		"Marketing": 0, "": 0,
	}
	for word, want := range months {
		if got := MonthNumber(word); got != want {
			t.Errorf("MonthNumber(%q) = %d, want %d", word, got, want)
		}
	}
	for _, word := range []string{"Present", "Actualidad", "aujourd'hui", "heute", "atual", "oggi", "heden", "حتى الآن", "حاليًا"} {
		if !IsPresentWord(word) {
			t.Errorf("IsPresentWord(%q) = false", word)
		}
	}
}

func TestDateRangesSplitStartAndEnd(t *testing.T) {
	t.Parallel()
	ranges := NewDateRanges()
	for line, want := range map[string][2]string{
		"2026-06 - Present":               {"2026-06", "Present"},
		"Lead Engineer 2018-04 – 2026-05": {"2018-04", "2026-05"},
		"marzo de 2021 – Actualidad":      {"marzo de 2021", "Actualidad"},
		"أيلول 2018 إلى شباط 2021":        {"أيلول 2018", "شباط 2021"},
		"مدير الإنتاج (مارس 2019 - الآن)": {"مارس 2019", "الآن"},
	} {
		m := ranges.FindStringSubmatch(line)
		if len(m) != 3 || m[1] != want[0] || m[2] != want[1] {
			t.Errorf("FindStringSubmatch(%q) = %q, want %q", line, m, want)
		}
	}
	for _, line := range []string{"كلية الآداب", "قسم الحساب 2018 - الانتاج", "مهندس 2019 - الانتاجية"} {
		if m := ranges.FindStringSubmatch(line); m != nil {
			t.Errorf("FindStringSubmatch(%q) = %q, want no range", line, m)
		}
	}
}
