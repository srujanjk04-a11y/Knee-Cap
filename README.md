# Smart Knee Cap

- `web/` - website (React): login, Bluetooth, live angle, exercise and history
## 1. Try the website (no hardware needed)

    cd web
    npm install
    npm run dev

Open the address shown (http://localhost:5173) in Chrome or Edge, sign up, then press **Demo mode**.

## 2. Use it on the laptop (your ESP32 code stays as it is)

1. Power the ESP32 and pair it in Windows Bluetooth settings.
2. Close any other app connected to it (only one can connect at a time).
3. Run `npm run dev`, press **Connect Knee Cap** and pick the ESP32 from the list.
4. Hold the leg straight and press **Calibrate** (this sends `C`, as the terminal app did).

## 3. Use it on an Android phone

Pair the ESP32 in the phone's Bluetooth settings and use an up-to-date Chrome.
The phone needs an `https://` address: run `npm run build` and upload `web/dist` to a host such as
Netlify. Or connect by USB with USB debugging on, open `chrome://inspect` on the laptop, add port
forwarding `5173 -> localhost:5173`, then open `http://localhost:5173` on the phone.

Accounts and history are saved separately on each device.

## 4. Check the accuracy

Compare with a goniometer at 0, 30, 45, 60 and 90 degrees, three times each, and record
the actual displayed values. This is a student prototype, not a medical device.

`firmware/knee_cap/` holds an alternative BLE program. This website does not use it.
