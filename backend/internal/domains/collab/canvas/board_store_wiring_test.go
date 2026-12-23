//go:build integration

package canvas_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
)

func init() { canvas.TestRepository = app.NewCanvasRepository }
