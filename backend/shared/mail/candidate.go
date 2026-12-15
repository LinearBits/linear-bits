package mail

type CandidateLetterData struct{ Body string }

const candidateLetterSource = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Candidate correspondence</title></head><body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1f2933;background:#ffffff"><div>{{nl2br .Body}}</div></body></html>`
