# Run the Python services locally

From the repository root:

```bash
make -C ml sync
make -C ml native-serving
make -C ml native-status
```

This starts Pad helpers on 8092, résumé parsing on 8091, deterministic News
on 8094, and the Voice compatibility API on 8095. Use `make -C ml native-down`
to stop the stack.

Use `make -C ml hub-serve` for the service directory on 8088. The gateway also
uses 8088 by default, so assign a distinct port if running both.

The optional tracking and notebook tools remain available for inspecting
historical data. The serving stack installs no local weight runtimes and has
no model training or artifact download commands.
