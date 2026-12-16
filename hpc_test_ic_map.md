# HPC EOL test → IC map

Which ICs sit in the signal path of each EOL tester check, traced from the
Nyle HPC V1.4 production netlist. ESP32s (U6 control, U14 IoT) are left out.
Connector pins are written `J{connector}.P{pin}`.

## Quick guide: failures that go together

| Failing together | Check |
|---|---|
| All NTCs + discharge/suction pressure + valve_fb | U7 (mux 1), U8 |
| Both flow channels + digital inputs | U11 (mux 2), U8 |
| Both mux groups at once | U8, I2C bus (shared with U13) |
| discharge + suction pressure | U1 |
| valve_fb + 0-10V output | U2 |
| Every relay | U13, U21 (12V) |
| cond_heat_aux + comp_heat_aux + res_d01 | Q27 / Q25 (shared safety) |
| No link to DUT | U15, R7 |

## Supplies

| IC | Rail | Feeds |
|---|---|---|
| U21 | 24V → 12V | LM358s (U1–U3), relay coils, U19, U20 |
| U19 | 12V → 3.3V | Muxes, I/O expanders, NTC pull-ups, U15 |
| U20 | 12V → 5V | U23 (PWM level shifter) |

## Connecting to DUT

| Channel | Connector | ICs | Key parts |
|---|---|---|---|
| Network link | J16 (Ethernet) | U15 | R7 |

R7 is the RMII reference clock between U15 and the IoT ESP32. If it's
missing, there's no Ethernet.

## NTCs

All 13 go through U7 (mux 1); U8 sets the mux channel.

| Channel | Connector | Mux ch | Pull-up / series |
|---|---|---|---|
| discharge_temp | J25.P8 | I0 | R201 / R204 |
| ambient_temp | J25.P12 | I1 | R203 / R206 |
| condenser_lwt | J25.P11 | I2 | R202 / R205 |
| tank_warm_temp | J26.P3 | I3 | R207 / R208 |
| condenser_ewt | J25.P9 | I4 | R209 / R212 |
| liquid_line_temp | J25.P13 | I5 | R210 / R213 |
| unused | J26.P5 | I6 | R211 / R214 |
| suction_temp | J25.P10 | I7 | R215 / R218 |
| evaporator_lwt | J25.P14 | I8 | R216 / R219 |
| tank_cold_temp | J26.P1 | I9 | R217 / R220 |
| evaporator_ewt | J30.P2 | I10 | R4 / R10 |
| evaporator_temp | J31.P2 | I11 | R2 / R8 |
| res_temp | J32.P2 | I12 | R1 (100K) / R5 |

U1 and U2 outputs also feed U7 directly, with no clamp. A U1/U2 output stuck
above 3.3V can pull every NTC reading cold. res_temp has the weakest pull-up
(100K), so it fails first.

## Pressure / flow analog

| Channel | Connector | ICs | Key parts |
|---|---|---|---|
| discharge_pressure | J4.P2 | U1 (A), U7 I13, U8 | R13 R14 R19 R22 |
| suction_pressure | J4.P4 | U1 (B), U7 I14, U8 | R38 R39 R41 R43 |
| valve_fb | J4.P8 | U2 (A), U7 I15, U8 | R15 R16 R20 R23 |
| condenser_flow | J3.P1 | U3 (B), U11 I0, U8 | – |
| evaporator_flow | J3.P5 | U3 (A), U11 I1, U8 | – |

Section A = pins 1–3, section B = pins 5–7. Flows use mux 2 (U11), not the
NTC mux.

## 0-10V analog output

| Channel | Connector | ICs | Key parts |
|---|---|---|---|
| /dac/voltage_setpoint | J1.P1 | U2 (B) | R27 R30 R37 R44 |

DAC (control ESP32 GPIO25, TP20) → R27 (100K) → U2.P5. Gain 4.3x set by
R37 (330K) / R30 (100K); R44 (0R) to J1.P1. Same U2 package as valve_fb.

## Digital inputs

All go through U11 (mux 2); U8 sets the mux channel.

| Channel | Connector | Mux ch | Transistor |
|---|---|---|---|
| oil_switch | J2.P14 | I4 | Q7 |
| comp_fb | J2.P12 | I5 | Q10 |
| fan_fb | J2.P15 | I8 | Q13 |
| blow_fb | J2.P13 | I6 | Q9 |
| boost_fb | J11.P3 | I10 | Q14 |
| aots | J2.P9 (?) | I2 | Q6 |
| comp_mpm | J2.P16 | I9 | Q12 |
| comp_ovld | J11.P1 | I7 | Q11 |
| res_di_2 | J2.P10 | I3 | Q5 |
| res_dig1 | J11.P4 | I11 | Q8 |

`aots` is matched by elimination to the /CONTROL/ESTOP net. Confirm on the
board.

## Relays (load confirm)

All driven from U13 (I/O expander).

| Channel | Connector | Relay | Transistors |
|---|---|---|---|
| comp | J12.P12 | K9 | Q17 Q19 Q20 Q31 |
| cond_pump | J12.P6 | K7 | Q29 |
| evap_heat | J9.P6 | K5 | Q22 Q23 Q24 Q26 |
| comp_heat_aux | J9.P10 | K4 | Q21 (+Q25 Q27) |
| cond_heat_aux | J9.P4 | K1 | Q16 (+Q25 Q27) |
| solenoid_valve | J12.P10 | K6 | Q28 |
| res_d01 | J9.P8 | K2 | Q18 (+Q25 Q27) |
| res_d02 | J12.P4 | K10 | Q32 |
| res_d03 | J9.P2 | K3 | Q15 |
| res_d04 | J12.P2 | K8 | Q30 |
| fan_pump_evap | J12.P8 | K11 | Q33 |

- comp needs both comp and comp_sfty (K9 interlock). The tester's setup
  dummy-load check uses it too.
- evap_heat needs evap_heat_sfty as well.
- K1, K2 and K4 coils share the Q27 safety switch (driven by Q25). If it
  fails, all three relays fail together.
- res_d02 (HGBV): K10.4 → J12.P4 on a 2 mm track. The schematic labels the
  J12.P4 side `N_120VAC_RES_DO_2_HGBV` (should be `L_`), so KiCad merges it into
  neutral; `tools/pcb_extract.py` corrects the net (`NET_FIXES`).

## EEV (in tester config, not in current runs)

| Channel | Connector | ICs |
|---|---|---|
| EEV1 / setpoint0 | J13 | U9, U8 |
| EEV2 / setpoint1 | J14 | U10, U8 |
