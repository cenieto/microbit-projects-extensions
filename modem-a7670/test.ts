// Runs only when this extension is opened as a project: checks how the answers are
// understood, and then uses the blocks in the simulator.
control.assert(modem.__parseSignal("\r\n+CSQ: 18,99\r\n\r\nOK\r\n") == 18, "signal")
control.assert(modem.__parseSignal("") == 99, "no signal")
control.assert(modem.__hasAccessPoint("+CGDCONT: 1,\"IP\",\"My.APN\",\"0.0.0.0\",0,0\r\n", "my.apn"), "same apn")
control.assert(!modem.__hasAccessPoint("+CGDCONT: 1,\"IP\",\"\",\"0.0.0.0\",0,0\r\n", "my.apn"), "another apn")
control.assert(modem.__parseIsRegistered("+CEREG: 0,5\r\n", "+CEREG:"), "registered")
control.assert(!modem.__parseIsRegistered("+CEREG: 0,2\r\n", "+CEREG:"), "searching")
control.assert(modem.__parseHttpStatus("OK\r\n\r\n+HTTPACTION: 0,200,2\r\n") == 200, "http status")
control.assert(modem.__parseBodyLength("+HTTPACTION: 0,200,2\r\n") == 2, "body length")
control.assert(modem.__parseEntryNumber("\r\nOK\r\n\r\n+HTTPREAD: 2\r\n57\r\n+HTTPREAD: 0\r\n") == 57, "entry number")
modem.connect("APN_DE_LA_SIM", SerialPin.P15, SerialPin.P14)
modem.sendToThingSpeak("TU_CLAVE_DE_ESCRITURA", 1798101720, 21, 1013, 50, 3.9)
basic.showNumber(modem.getSignal())
