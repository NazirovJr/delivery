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

## Notes for app changes

- The apps send `X-App-Language: tg` or `ru` from the Apollo link; the server
  falls back to Russian.
- The server recalculates delivery fee, tax and total. The customer app's
  preview uses the same formula, so they match while `costType` and
  `deliveryRate` come from `configuration`.
- Set `EXPO_ACCESS_TOKEN` on the server if Expo push security is enabled.
- Couriers and store staff sign in with the username and password created in
  the admin; customers sign in by phone number and SMS code.
