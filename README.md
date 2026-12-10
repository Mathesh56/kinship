# Kinship — a blood donation network

Kinship is a small web app for a neighbourhood blood desk. It shows how many units
of each blood group are on the shelf, lets members ask for blood or offer a
donation, and helps the desk find compatible donors.

This is an original project. It is not a copy of any existing blood bank system.
It has no framework, no build step and no database server.

## Run it

You need Node.js 18 or newer.

```bash
npm start
```

Then open <http://localhost:3000>.

The app saves its data in `data/db.json`. Delete that file to start again with the
sample data.

## Demo accounts

| Role   | Email                 | Password    |
| ------ | --------------------- | ----------- |
| Desk   | staff@kinship.test    | staff1234   |
| Member | marcus@kinship.test   | member1234  |
| Member | priya@kinship.test    | member1234  |

Desk volunteers can also join with the invite code `KINSHIP-2026`
(set `STAFF_INVITE` to change it).

## What each role can do

**Member**

- Ask for blood: patient, age, group, units, hospital, city, urgency.
- See compatible members for an open request, in their own city first.
- Offer a donation (1 to 3 units) if 56 days have passed since the last one.
- Mark themselves available or unavailable to give.
- Follow the status of every request and offer.

**Desk (staff)**

- See totals, low-stock groups and recent activity.
- Approve or decline requests. Approval takes units off the shelf and fails if
  the shelf is short.
- Approve or decline donation offers. Approval puts units on the shelf and sets
  the donor's 56-day rest date.
- Adjust the shelf by one unit at a time for deliveries and corrections.
- See the compatible, eligible members for each open request.

**Public**

- Live stock count and a compatibility table.
- Emergency board with urgent and critical open needs.

## Files

```
server.js        HTTP server, JSON store, sessions and the API
public/          interface (index.html, styles.css, app.js)
data/db.json     the saved sample data (created on first run)
```

## Notes

- Passwords are salted and hashed with scrypt. Sessions live in memory, so a
  restart signs everyone out.
- All data is fictional.
