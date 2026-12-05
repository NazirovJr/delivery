# Changes made in the Enatega apps

The apps now live in `../apps` and the changes this backend needs are done
there. See [apps/README.md](../../apps/README.md) for the list and for what is
still needed before a store build (Expo and Firebase projects, Maps keys,
server address).

After changing GraphQL documents in the apps, refresh and check the contract:

```bash
python tools/extract_enatega_ops.py ../apps contract
python tools/validate_contract.py
pytest
```
