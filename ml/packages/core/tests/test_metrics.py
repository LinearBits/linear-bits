from linearml_core.metrics import SimpleMetrics


def test_render_groups_latency_by_method_and_path_across_status_codes():
    metrics = SimpleMetrics(service="model")
    metrics.observe("POST", "/predict", 503, 0.5)
    metrics.observe("GET", "/predict", 200, 0.125)
    metrics.observe("POST", "/predict", 200, 0.25)
    metrics.observe("POST", "/predict", 200, 0.125)

    samples = [line for line in metrics.render().splitlines() if not line.startswith("#")]
    assert samples == [
        'http_requests_total{service="model",method="GET",path="/predict",status="200"} 1',
        'http_requests_total{service="model",method="POST",path="/predict",status="200"} 2',
        'http_requests_total{service="model",method="POST",path="/predict",status="503"} 1',
        'http_request_duration_seconds_sum{service="model",method="GET",path="/predict"} 0.125000',
        'http_request_duration_seconds_sum{service="model",method="POST",path="/predict"} 0.875000',
        'http_request_duration_seconds_count{service="model",method="GET",path="/predict"} 1',
        'http_request_duration_seconds_count{service="model",method="POST",path="/predict"} 3',
    ]


def test_render_escapes_prometheus_labels():
    metrics = SimpleMetrics(service='svc"\nline')
    metrics.observe("GET", '/a"b\nc\\d', 200, 0.1)
    rendered = metrics.render()
    assert 'service="svc\\"\\nline"' in rendered
    assert 'path="/a\\"b\\nc\\\\d"' in rendered
    assert '\nline"' not in rendered


def test_unknown_http_methods_bucket_into_other():
    metrics = SimpleMetrics(service="model")
    metrics.observe("FOOBAR_1", "/predict", 405, 0.01)
    metrics.observe("FOOBAR_2", "/predict", 405, 0.02)
    rendered = metrics.render()
    assert 'method="FOOBAR_1"' not in rendered
    assert 'method="FOOBAR_2"' not in rendered
    expected = 'http_requests_total{service="model",method="OTHER",path="/predict",status="405"} 2'
    assert expected in rendered
