# Company Logos Folder

Drop company logo files here named by their uppercase NEPSE ticker symbol:

- `NABIL.svg` (or `NABIL.png`)
- `NICA.svg` (or `NICA.png`)
- `UPPER.svg` (or `UPPER.png`)

NEPSE Pulse checks logos in this order:
1. Custom logos saved in browser `localStorage` (`nepse_custom_logos`) via **Import Logo Map (JSON)** / **Upload Logos**
2. `/logos/SYMBOL.svg` or `/logos/SYMBOL.png` in this folder
3. Automatic sector-colored monogram badge fallback
