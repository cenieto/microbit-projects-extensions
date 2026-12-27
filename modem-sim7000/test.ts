// Runs only when this extension is opened as a project: checks how the answers are
// understood, and then uses the blocks in the simulator.
control.assert(modem.__parseSignal("\r\n+CSQ: 18,99\r\n\r\nOK\r\n") == 18, "signal")
control.assert(modem.__parseSignal("") == 99, "no signal")
control.assert(modem.__parseIsConnectionOpen("+SAPBR: 1,1,\"10.0.0.1\"\r\n"), "connection open")
control.assert(!modem.__parseIsConnectionOpen("+SAPBR: 1,3,\"0.0.0.0\"\r\n"), "connection closed")
control.assert(modem.__parseHttpStatus("OK\r\n\r\n+HTTPACTION: 0,200,2\r\n") == 200, "http status")
control.assert(modem.__parseEntryNumber("\r\n+HTTPREAD: 2\r\n57\r\nOK\r\n") == 57, "entry number")
modem.connect("APN_DE_LA_SIM", SerialPin.P15, SerialPin.P14)
modem.sendToThingSpeak("TU_CLAVE_DE_ESCRITURA", 1798101720, 21, 1013, 50, 3.9)
basic.showNumber(modem.getSignal())
