# NYL-000002

**Latest: attempt 5 — FAIL** · tested 2026-12-08 16:12 · control FW unknown · 5 attempts

[Open the board view](https://elovejoy-nyle.github.io/redintegrate/records/NYL-000002/) to see the failing parts on the PCB.

## Failing in the latest attempt

| Channel | Measured | Expected |
|---|---|---|
| network link | no link to DUT (LAN8720/iot?) |  |
| firmware variables | failed to enter test mode |  |
| discharge_temp | no read | 76.5 +/-4.0 |
| ambient_temp | no read | 76.9 +/-4.0 |
| condenser_lwt | no read | 76.7 +/-4.0 |
| tank_warm_temp | no read | 76.9 +/-4.0 |
| condenser_ewt | no read | 77.1 +/-4.0 |
| liquid_line_temp | no read | 77.4 +/-4.0 |
| unused | no read | 77.3 +/-4.0 |
| suction_temp | no read | 76.6 +/-4.0 |
| evaporator_lwt | no read | 77.6 +/-4.0 |
| tank_cold_temp | no read | 77.2 +/-4.0 |
| evaporator_ewt | no read | 77.2 +/-4.0 |
| evaporator_temp | no read | 77.6 +/-4.0 |
| res_temp | no read | 97.5 +/-4.0 |
| discharge_pressure | no read | 246.9 +/-23.46 |
| suction_pressure | no read | 64.1 +/-11.50 |
| valve_fb | no read | 4.9 +/-0.25 |
| condenser_flow | no read | 32.3 +/-3.50 |
| evaporator_flow | no read | 31.3 +/-2.60 |
| /dac/voltage_setpoint @ 2/5/8V | plc 0.00 · 0.00 · 0.00 | 2 · 5 · 8 V (±10%) |
| oil_switch | no read | != 0 when driven |
| comp_fb | no read | != 0 when driven |
| fan_fb | no read | != 0 when driven |
| blow_fb | no read | != 0 when driven |
| boost_fb | no read | != 0 when driven |
| aots | no read | != 0 when driven |
| comp_mpm | no read | != 0 when driven |
| comp_ovld | no read | != 0 when driven |
| res_di_2 | no read | != 0 when driven |
| res_dig1 | no read | != 0 when driven |
| comp | I0 LOW, load 0A | I0 asserts then clears |
| cond_pump | I0 LOW, load 0A | I0 asserts then clears |
| evap_heat | I0 LOW, load 0A | I0 asserts then clears |
| comp_heat_aux | I0 LOW, load 0A | I0 asserts then clears |
| cond_heat_aux | I0 LOW, load 0A | I0 asserts then clears |
| solenoid_valve | I0 LOW, load 0A | I0 asserts then clears |
| res_d01 | I0 LOW, load 0A | I0 asserts then clears |
| res_d02 | I0 LOW, load 0A | I0 asserts then clears |
| res_d03 | I0 LOW, load 0A | I0 asserts then clears |
| res_d04 | I0 LOW, load 0A | I0 asserts then clears |
| fan_pump_evap | I0 LOW, load 0A | I0 asserts then clears |

## Attempts

| Attempt | Verdict | Tested | Report |
|---|---|---|---|
| r5 | FAIL | 2026-12-08 16:12 | [NYL-000002-r5.md](md/NYL-000002-r5.md) |
| r4 | PASS | 2026-12-04 10:47 | [NYL-000002-r4.md](md/NYL-000002-r4.md) |
| r3 | FAIL | 2026-08-24 12:06 | [NYL-000002-r3.json](json/NYL-000002-r3.json) |
| r2 | FAIL | 2026-08-24 10:55 | [NYL-000002-r2.json](json/NYL-000002-r2.json) |
| r1 | FAIL | 2026-08-24 10:54 | [NYL-000002.json](json/NYL-000002.json) |
