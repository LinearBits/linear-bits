// Package resumeread is the one way LinearBits turns résumé text into data.
//
// Reading a résumé is a single LLM call, made when someone uploads a file, and
// there is no rule-based fallback. The call is built to spend few tokens:
//
//   - The text goes out as numbered lines. Long passages come back as line
//     references ("@12-14"), not retyped, so the reply is a fraction of the
//     résumé's size and the wording is the file's own.
//   - Everything that can be worked out from the reply (bullet tags, section
//     titles, weights) is worked out here instead of being asked for.
//   - Reading the same text again for the same owner costs nothing while the
//     reading is cached.
//
// The reply also explains the terms a general reader would not know, so hover
// cards never need a call of their own.
package resumeread
