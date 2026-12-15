from linearml_core.errors import error_body, error_detail


def test_error_shapes():
    assert error_body("x", "y") == {"error": {"code": "x", "message": "y"}}
    assert error_detail("x", "y", module="demo") == {
        "code": "x",
        "message": "y",
        "module": "demo",
    }
