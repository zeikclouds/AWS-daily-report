# AWS daily report list

An interactive, zero-dependency web application for managing **AWS Daily Reports**, **Weekly AWS Project Input & Output Graphs (Fri–Thu)**, **Teton3pds L11 & Non Teton Rack Tracking**, **Gen 6 Hourly Shift Reports**, and **Account Profiles with Admin Access Control** — shareable live across any laptop or mobile phone on your local Wi-Fi / LAN.

## Features

- **Summary Dashboard**
  - Live weekly graphs, stat cards, donut share, output completion trends, and ranking for **Headnode L10**, **Jbog L10**, **Teton3pds L11**, and **CM SW L10**.
- **Account Profile & Admin Access Control**
  - Built-in Administrator (`admin001` / `password`) can view all user accounts, reveal passwords, toggle per-user module permissions, and monitor **Online Users Now** in real time.
  - Self-registration for standard user accounts (`YMXXXXX` format) starting with Empty Settings (Account Profile & Change Password only) until Admin grants access.
- **AWS Project (Friday – Thursday)**
  - Track weekly Input & Output totals and hover comments for **Headnode L10**, **Jbog L10**, **Teton3pds Rack L11**, and **CM SW L10**.
  - **Graph Settings** modal with 7-day batch editing, dedicated Clear Total Input/Output & Clear Input/Output Comment controls, Saved Date History, and automatic 1-month (30-day) data clearing.
- **Daily Report AWS**
  - **TETON3PDS & Non-TETON** daily Capacity, Plan, Actual, GAP, and Percentage sheet.
  - **Testing & Pending Status** (`Capacity`, `Current Testing`, `Pending Retest`, `Pending POT / WT`, `RN / Failed blade`).
  - **Gen 6 — Hourly Shift Report** (`DAY SHIFT` / `NIGHT SHIFT`, Team `A` / `B` / `C`, 12 hourly rows, Remarks, `TOTAL`, and `GRAND TOTAL`).
- **Teton3pds L11 & Non Teton Rack**
  - Read-only rack tracking sheets with **`+ Add Information`**, **`Edit`**, and **`Del`** controls, **Test Bay (`Bay 1`–`Bay 11`)**, **Rack Location (`RK-XXX`, e.g., `RK-0101`)**, Serial No., Part No., Stage, Remarks, filtering, Copy Table, CSV Export, and Print/PDF.
- **Local Network (LAN) Live Sharing**
  - Double-click `Start-LAN-Server.bat` to share the system and sync live data across all laptops and mobile phones on the same Wi-Fi (no Node.js or Python required).
  - Run `Allow-LAN-Firewall.bat` once as Administrator if Windows Firewall blocks incoming connections on port `8080`.
