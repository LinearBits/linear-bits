package games

// matchSubmitsPerHour is well above a human playing back-to-back duels.
const matchSubmitsPerHour = 60

// matchResultsPerDay caps the results that rate an account per day. Each one
// pays XP and moves rating and streaks, and only the caller's own row is
// checked, so the hourly bound alone let a script bank 1,440 wins a day.
const matchResultsPerDay = 100
