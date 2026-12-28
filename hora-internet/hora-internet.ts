/**
 * Real time in UTC, as a Unix timestamp. Who is asked depends on what the micro:bit is
 * connected to:
 *
 * - Simulator: the clock of the computer.
 * - USB cable: the program estacion-thingspeak, which writes lines like "hora:1798101720".
 * - Wifi: an internet time service (NTP), with the AT commands of the ESP8266. Another
 *   extension connects the wifi before, for example ESP8266_IoT of ELECFREAKS.
 * - Modem: an internet time service (NTP), with the AT commands of the SIM7000.
 *
 * The micro:bit keeps counting from the last answer, and forgets it when it is switched off.
 * With the modem no other extension is needed.
 */
//% color=#2E7DB2 icon="\uf017" block="Hora de internet"
namespace internetTime {
    const TIME_SERVER = "pool.ntp.org"
    const USB_MESSAGE_PREFIX = "hora:"
    const WIFI_ANSWER_PREFIX = "+CIPSNTPTIME:"
    const WIFI_NETWORK_PREFIX = "+CWJAP:"
    const WIFI_BUSY_ANSWER = "busy"
    const MODEM_ANSWER_PREFIX = "+CNTP:"
    const MODEM_CLOCK_PREFIX = "+CCLK:"
    // Some SIM cards or networks do not let the modem reach one of them.
    const MODEM_TIME_SERVERS = [TIME_SERVER, "time.google.com"]
    const MODEM_TIME_IS_CORRECT = 1
    const ERROR_ANSWER = "ERROR"
    const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    // Before it gets the time, the wifi module answers with a date of 1970.
    const FIRST_YEAR_THAT_CAN_BE_RIGHT = 2025
    // A modem that does not know the time answers with the year 80 (1980).
    const LAST_YEAR_THAT_CAN_BE_RIGHT = 2069
    const SECONDS_PER_DAY = 86400
    const SECONDS_PER_QUARTER_OF_AN_HOUR = 900

    // What is shown after the cross, when the time does not arrive by wifi.
    const WIFI_MODULE_DOES_NOT_ANSWER = 0
    const WIFI_IS_NOT_CONNECTED = 1
    const TIME_SERVICE_DOES_NOT_ANSWER = 2

    const WIFI_ATTEMPTS = 15
    // The extension of ELECFREAKS waits less than 4 seconds for the router, and many need more.
    const WIFI_CONNECTION_ATTEMPTS = 20
    const PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS = 1000
    // Nothing else runs in the micro:bit during this wait. The wifi module answers much sooner.
    const LONGEST_WAIT_WITHOUT_PAUSES_IN_MILLISECONDS = 500
    const WAIT_BETWEEN_READINGS_IN_MICROSECONDS = 1000
    const PAUSE_BETWEEN_CHECKS_IN_MILLISECONDS = 20
    const SHORT_WAIT_IN_MILLISECONDS = 2000
    const WAIT_FOR_THE_MODEM_NETWORK_IN_MILLISECONDS = 85000
    const WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS = 65000
    const DURATION_OF_THE_ICON_IN_MILLISECONDS = 1000
    // An answer of the modem does not fit in the 20 bytes that the micro:bit has by default.
    const SERIAL_BUFFER_SIZE_IN_BYTES = 128

    let receivedTimestampInSeconds = 0
    let runningTimeOfTheAnswerInMilliseconds = 0
    let lastModemTimeCode = 0
    let lastWifiProblem = WIFI_MODULE_DOES_NOT_ANSWER

    /**
     * Milliseconds since 1970-01-01, in UTC. In the simulator, U::now is a function that
     * MakeCode already has (pxsim.U.now). On a real micro:bit it is the one in
     * hora-internet.cpp, which gives 0.
     */
    //% shim=U::now
    declare function readComputerClockInMilliseconds(): number;

    /**
     * La hora real, en segundos desde el 1 de enero de 1970 (UTC).
     * En el simulador es la del ordenador. En la micro:bit hay que ponerla antes en hora; si no, vale 0.
     */
    //% blockId=internet_time_in_seconds
    //% block="hora real"
    //% weight=100
    export function getUnixTimestampInSeconds(): number {
        const isSimulator = isRunningInSimulator()
        if (isSimulator) {
            return Math.floor(readComputerClockInMilliseconds() / 1000)
        }
        return readMicrobitClockInSeconds()
    }

    /**
     * Dice si la micro:bit ya sabe la hora.
     */
    //% blockId=internet_time_is_clock_set
    //% block="está en hora"
    //% weight=95
    export function isClockSet(): boolean {
        return isRunningInSimulator() || receivedTimestampInSeconds > 0
    }

    /**
     * Pone en hora la micro:bit con el ordenador, por el cable USB. Va en "al iniciar".
     * Dibuja un reloj y espera a que el programa estacion-thingspeak le diga la hora.
     */
    //% blockId=internet_time_set_clock_from_computer
    //% block="poner en hora por el cable USB"
    //% weight=90
    export function setClockFromComputer(): void {
        const isSimulator = isRunningInSimulator()
        if (!isSimulator) {
            listenToTheComputer()
            showWaitingClockIfNeeded()
            waitUntilClockIsSet()
            showIconAndClear(IconNames.Yes)
        }
    }

    /**
     * Pone en hora la micro:bit con un servicio de internet, por wifi.
     * Antes hay que conectar el wifi. Si no lo consigue, enseña una ✖ y un número: 0, el módulo wifi no contesta;
     * 1, no hay wifi; 2, el servicio de hora no contesta. Después sigue con la hora que tenía.
     */
    //% blockId=internet_time_set_clock_from_wifi
    //% block="poner en hora por wifi"
    //% weight=85
    export function setClockFromWifi(): void {
        const isSimulator = isRunningInSimulator()
        if (!isSimulator) {
            const wasClockSet = isClockSet()
            showWaitingClockIfNeeded()
            const timestampInSeconds = askWifiForTheTime()
            finishSettingClock(timestampInSeconds, wasClockSet)
            showProblemNumberIfNeeded(lastWifiProblem)
        }
    }

    /**
     * Pone en hora la micro:bit con un servicio de internet, por el módem SIM7000.
     * Antes hay que encender el módem y redirigir el puerto serie a sus pines.
     * Si no lo consigue, enseña una ✖ y un número que dice qué ha pasado, y sigue con la hora que tenía.
     * @param accessPointName el APN de la tarjeta SIM
     */
    //% blockId=internet_time_set_clock_from_modem
    //% block="poner en hora por el módem|APN %accessPointName"
    //% accessPointName.defl="APN_DE_LA_SIM"
    //% weight=80
    export function setClockFromModem(accessPointName: string): void {
        const isSimulator = isRunningInSimulator()
        if (!isSimulator) {
            const wasClockSet = isClockSet()
            showWaitingClockIfNeeded()
            const timestampInSeconds = askModemForTheTime(accessPointName)
            finishSettingClock(timestampInSeconds, wasClockSet)
            showProblemNumberIfNeeded(lastModemTimeCode)
        }
    }

    // ---------------------------------------------------------------- the three connections

    function listenToTheComputer(): void {
        serial.onDataReceived(serial.delimiters(Delimiters.NewLine), function () {
            const line = serial.readUntil(serial.delimiters(Delimiters.NewLine))
            keepTimestampIfValid(__parseUsbMessage(line))
        })
    }

    function askWifiForTheTime(): number {
        const isConnected = waitForTheWifi()
        if (isConnected) {
            lastWifiProblem = TIME_SERVICE_DOES_NOT_ANSWER
            return askTimeServiceThroughWifi()
        }
        return 0
    }

    /** Waits for the router. Returns whether the wifi is connected, and keeps the problem if it is not. */
    function waitForTheWifi(): boolean {
        lastWifiProblem = WIFI_MODULE_DOES_NOT_ANSWER
        for (let attempt = 0; attempt < WIFI_CONNECTION_ATTEMPTS; attempt++) {
            const answer = sendCommandToSharedSerialPort("AT+CWJAP?")
            const isConnected = findCompleteLine(answer, WIFI_NETWORK_PREFIX).length > 0
            if (isConnected) {
                return true
            }
            const isModuleAnswering = __isWifiModuleAnswer(answer)
            if (isModuleAnswering) {
                lastWifiProblem = WIFI_IS_NOT_CONNECTED
            }
            basic.pause(PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS)
        }
        return false
    }

    function askTimeServiceThroughWifi(): number {
        let isServiceChosen = false
        let timestampInSeconds = 0
        let attemptsLeft = WIFI_ATTEMPTS
        let shouldAskAgain = true
        while (shouldAskAgain) {
            const shouldChooseService = !isServiceChosen
            if (shouldChooseService) {
                isServiceChosen = chooseTimeServiceOfTheWifi()
            }
            basic.pause(PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS)
            const answer = sendCommandToSharedSerialPort("AT+CIPSNTPTIME?")
            // Before the service is chosen, the time would be the one of China.
            timestampInSeconds = isServiceChosen ? __parseWifiAnswer(findCompleteLine(answer, WIFI_ANSWER_PREFIX)) : 0
            attemptsLeft += -1
            shouldAskAgain = timestampInSeconds == 0 && attemptsLeft > 0
        }
        return timestampInSeconds
    }

    /**
     * Time zone 0: the answer is in UTC. It is sent every time because the extension of
     * ELECFREAKS sets the time zone of China whenever it starts the wifi module.
     * Returns false if the module has not accepted it, for example because it is busy.
     */
    function chooseTimeServiceOfTheWifi(): boolean {
        const answer = sendCommandToSharedSerialPort(`AT+CIPSNTPCFG=1,0,"${TIME_SERVER}","time.google.com"`)
        return findCompleteLine(answer, "OK").length > 0
    }

    /**
     * Writes an AT command and returns the whole answer, up to the final OK or ERROR.
     *
     * The extension that connects the wifi also reads the serial port, when a line arrives.
     * The micro:bit only changes to another task when the current one pauses, so this function
     * waits without basic.pause: that way the other extension cannot take the answer. The final
     * OK is read too, so that the other extension does not take it for the answer to its next command.
     */
    function sendCommandToSharedSerialPort(command: string): string {
        serial.readString()
        serial.writeString(command + "\r\n")
        const startInMilliseconds = input.runningTime()
        let receivedText = ""
        let shouldKeepReading = true
        while (shouldKeepReading) {
            control.waitMicros(WAIT_BETWEEN_READINGS_IN_MICROSECONDS)
            receivedText = receivedText + serial.readString()
            const isAnswerComplete = findCompleteLine(receivedText, "OK").length > 0 || findCompleteLine(receivedText, ERROR_ANSWER).length > 0
            const isTooLate = input.runningTime() - startInMilliseconds > LONGEST_WAIT_WITHOUT_PAUSES_IN_MILLISECONDS
            shouldKeepReading = !isAnswerComplete && !isTooLate
        }
        return receivedText
    }

    function askModemForTheTime(accessPointName: string): number {
        serial.setRxBufferSize(SERIAL_BUFFER_SIZE_IN_BYTES)
        sendAtCommand(`AT+SAPBR=3,1,"APN","${accessPointName}"`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        // If the connection is already open, the modem answers ERROR, and it can be used.
        sendAtCommand("AT+SAPBR=1,1", "OK", WAIT_FOR_THE_MODEM_NETWORK_IN_MILLISECONDS)
        sendAtCommand("AT+CNTPCID=1", "OK", SHORT_WAIT_IN_MILLISECONDS)
        for (let serverIndex = 0; serverIndex < MODEM_TIME_SERVERS.length; serverIndex++) {
            const timestampInSeconds = askTimeServerThroughModem(MODEM_TIME_SERVERS[serverIndex])
            const hasTheTime = timestampInSeconds > 0
            if (hasTheTime) {
                return timestampInSeconds
            }
        }
        return askModemForTheTimeOfTheNetwork()
    }

    /**
     * Depending on its version, the modem gives the time in the answer ('+CNTP: 1,"2026/12/24,08:42:00"')
     * or only says that its own clock is right now ("+CNTP: 1"), and then the clock is read.
     */
    function askTimeServerThroughModem(timeServer: string): number {
        // Time zone 0: the clock of the modem is set in UTC.
        sendAtCommand(`AT+CNTP="${timeServer}",0`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        const answer = sendAtCommand("AT+CNTP", MODEM_ANSWER_PREFIX, WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS)
        lastModemTimeCode = __parseModemTimeCode(answer)
        const timestampInTheAnswer = __parseModemAnswer(answer)
        const shouldReadTheClock = timestampInTheAnswer == 0 && lastModemTimeCode == MODEM_TIME_IS_CORRECT
        if (shouldReadTheClock) {
            // The clock is in UTC now, although the modem may write another time zone after it.
            return __parseModemClock(readClockOfTheModem(), false)
        }
        return timestampInTheAnswer
    }

    /** The mobile network can also give the time, without any time service. Not every company does. */
    function askModemForTheTimeOfTheNetwork(): number {
        const timestampInSeconds = __parseModemClock(readClockOfTheModem(), true)
        // Asks the modem to keep the time of the network the next time that it connects.
        sendAtCommand("AT+CLTS=1", "OK", SHORT_WAIT_IN_MILLISECONDS)
        return timestampInSeconds
    }

    function readClockOfTheModem(): string {
        return sendAtCommand("AT+CCLK?", MODEM_CLOCK_PREFIX, SHORT_WAIT_IN_MILLISECONDS)
    }

    /**
     * Writes an AT command and waits for the line of the answer that has a prefix.
     * Returns "" if the answer is an error or does not arrive.
     */
    function sendAtCommand(command: string, answerPrefix: string, longestWaitInMilliseconds: number): string {
        serial.readString()
        serial.writeString(command + "\r\n")
        const startInMilliseconds = input.runningTime()
        let receivedText = ""
        let shouldKeepReading = true
        while (shouldKeepReading) {
            basic.pause(PAUSE_BETWEEN_CHECKS_IN_MILLISECONDS)
            receivedText = receivedText + serial.readString()
            const line = findCompleteLine(receivedText, answerPrefix)
            const hasAnswer = line.length > 0
            if (hasAnswer) {
                return line
            }
            const hasError = findCompleteLine(receivedText, ERROR_ANSWER).length > 0
            const isTooLate = input.runningTime() - startInMilliseconds > longestWaitInMilliseconds
            shouldKeepReading = !hasError && !isTooLate
        }
        return ""
    }

    function findCompleteLine(text: string, wantedText: string): string {
        const lines = text.split("\n")
        // The last piece has no line ending yet: it may still be arriving.
        for (let lineIndex = 0; lineIndex < lines.length - 1; lineIndex++) {
            const hasWantedText = lines[lineIndex].indexOf(wantedText) >= 0
            if (hasWantedText) {
                return lines[lineIndex]
            }
        }
        return ""
    }

    // ---------------------------------------------------------------- understanding the answers
    // These functions are public only so that they can be tested: the simulator has no serial input.

    /** "hora:1798101720" -> 1798101720; 0 if it is another line. */
    export function __parseUsbMessage(line: string): number {
        const isTimeMessage = line.substr(0, USB_MESSAGE_PREFIX.length) == USB_MESSAGE_PREFIX
        if (isTimeMessage) {
            return numberOrZero(line.substr(USB_MESSAGE_PREFIX.length))
        }
        return 0
    }

    /** The module repeats what it receives: only OK, ERROR or "busy" show that it understands. */
    export function __isWifiModuleAnswer(answer: string): boolean {
        return findCompleteLine(answer, "OK").length > 0
            || findCompleteLine(answer, ERROR_ANSWER).length > 0
            || findCompleteLine(answer, WIFI_BUSY_ANSWER).length > 0
    }

    /** "+CIPSNTPTIME:Thu Dec 24 08:42:00 2026" -> 1798101720; 0 if there is no valid time. */
    export function __parseWifiAnswer(answer: string): number {
        const timeText = findTextAfter(answer, WIFI_ANSWER_PREFIX)
        // Days below 10 may have two spaces before them.
        const words = timeText.split(" ").filter(word => word.length > 0)
        const hasEveryWord = words.length >= 5
        if (hasEveryWord) {
            const monthNumber = MONTH_NAMES.indexOf(words[1]) + 1
            return buildTimestampOrZero(numberOrZero(words[4]), monthNumber, numberOrZero(words[2]), words[3])
        }
        return 0
    }

    /** '+CNTP: 1,"2026/12/24,08:42:00"' -> 1798101720; 0 if there is no valid time. */
    export function __parseModemAnswer(answer: string): number {
        const quotedPieces = findTextAfter(answer, MODEM_ANSWER_PREFIX).split("\"")
        const hasTime = quotedPieces.length >= 3
        if (hasTime) {
            const dateAndTime = quotedPieces[1].split(",")
            const dateNumbers = dateAndTime[0].split("/")
            const hasDateAndTime = dateAndTime.length == 2 && dateNumbers.length == 3
            if (hasDateAndTime) {
                return buildTimestampOrZero(numberOrZero(dateNumbers[0]), numberOrZero(dateNumbers[1]), numberOrZero(dateNumbers[2]), dateAndTime[1])
            }
        }
        return 0
    }

    /** '+CNTP: 1' -> 1 (correct); '+CNTP: 61' -> 61 (network error); 0 if there is no answer. */
    export function __parseModemTimeCode(answer: string): number {
        return numberOrZero(findTextAfter(answer, MODEM_ANSWER_PREFIX).split(",")[0].trim())
    }

    /**
     * '+CCLK: "26/12/24,09:42:00+04"' -> 1798101720 if the time zone counts (+04 are 4 quarters of
     * an hour); 0 if the clock is not set.
     */
    export function __parseModemClock(answer: string, shouldApplyTimeZone: boolean): number {
        const quotedPieces = findTextAfter(answer, MODEM_CLOCK_PREFIX).split("\"")
        const hasTime = quotedPieces.length >= 3
        if (hasTime) {
            const clockText = quotedPieces[1]
            const dateNumbers = clockText.substr(0, 8).split("/")
            const hasDate = dateNumbers.length == 3
            if (hasDate) {
                const timestampInSeconds = buildTimestampOrZero(2000 + numberOrZero(dateNumbers[0]), numberOrZero(dateNumbers[1]), numberOrZero(dateNumbers[2]), clockText.substr(9, 8))
                const shouldSubtractTimeZone = shouldApplyTimeZone && timestampInSeconds > 0
                return shouldSubtractTimeZone ? timestampInSeconds - readTimeZoneInSeconds(clockText.substr(17)) : timestampInSeconds
            }
        }
        return 0
    }

    /** "+04" -> 3600; "-20" -> -18000. */
    function readTimeZoneInSeconds(timeZoneText: string): number {
        const sign = timeZoneText.charAt(0) == "-" ? -1 : 1
        return sign * numberOrZero(timeZoneText.substr(1, 2)) * SECONDS_PER_QUARTER_OF_AN_HOUR
    }

    function findTextAfter(answer: string, prefix: string): string {
        const prefixPosition = answer.indexOf(prefix)
        const hasPrefix = prefixPosition >= 0
        if (hasPrefix) {
            return answer.substr(prefixPosition + prefix.length)
        }
        return ""
    }

    function numberOrZero(text: string): number {
        const value = parseInt(text)
        const isNumber = value > 0
        return isNumber ? value : 0
    }

    function buildTimestampOrZero(year: number, month: number, day: number, timeText: string): number {
        const timeNumbers = timeText.split(":")
        const isValid = year >= FIRST_YEAR_THAT_CAN_BE_RIGHT && year <= LAST_YEAR_THAT_CAN_BE_RIGHT && month >= 1 && month <= 12
            && day >= 1 && day <= 31 && timeNumbers.length == 3
        if (isValid) {
            return countDaysSince1970(year, month, day) * SECONDS_PER_DAY
                + numberOrZero(timeNumbers[0]) * 3600 + numberOrZero(timeNumbers[1]) * 60 + numberOrZero(timeNumbers[2])
        }
        return 0
    }

    /** Counts from March, so that the day that leap years add is the last one of the year. */
    function countDaysSince1970(year: number, month: number, day: number): number {
        const isJanuaryOrFebruary = month <= 2
        const yearStartingInMarch = isJanuaryOrFebruary ? year - 1 : year
        const monthStartingInMarch = isJanuaryOrFebruary ? month + 9 : month - 3
        const dayOfYear = Math.idiv(153 * monthStartingInMarch + 2, 5) + day - 1
        const leapDays = Math.idiv(yearStartingInMarch, 4) - Math.idiv(yearStartingInMarch, 100) + Math.idiv(yearStartingInMarch, 400)
        return yearStartingInMarch * 365 + leapDays + dayOfYear - 719468
    }

    // ---------------------------------------------------------------- the clock of the micro:bit

    function isRunningInSimulator(): boolean {
        return readComputerClockInMilliseconds() > 0
    }

    function keepTimestampIfValid(timestampInSeconds: number): void {
        const isValidTimestamp = timestampInSeconds > 0
        if (isValidTimestamp) {
            receivedTimestampInSeconds = timestampInSeconds
            runningTimeOfTheAnswerInMilliseconds = input.runningTime()
        }
    }

    /** The last answer plus the time that has passed since then; 0 without answers. */
    function readMicrobitClockInSeconds(): number {
        const hasTheTime = receivedTimestampInSeconds > 0
        if (hasTheTime) {
            const elapsedTimeInMilliseconds = input.runningTime() - runningTimeOfTheAnswerInMilliseconds
            return receivedTimestampInSeconds + Math.idiv(elapsedTimeInMilliseconds, 1000)
        }
        return 0
    }

    function waitUntilClockIsSet(): void {
        let shouldKeepWaiting = !isClockSet()
        while (shouldKeepWaiting) {
            basic.pause(PAUSE_BETWEEN_CHECKS_IN_MILLISECONDS)
            shouldKeepWaiting = !isClockSet()
        }
    }

    /** The icons are only for the first time: later corrections of the clock are silent. */
    function finishSettingClock(timestampInSeconds: number, wasClockSet: boolean): void {
        keepTimestampIfValid(timestampInSeconds)
        const shouldShowIcon = !wasClockSet
        if (shouldShowIcon) {
            const icon = isClockSet() ? IconNames.Yes : IconNames.No
            showIconAndClear(icon)
        }
    }

    /** After the ✖, the number says what to check. The README explains the numbers. */
    function showProblemNumberIfNeeded(problemNumber: number): void {
        const shouldShowNumber = !isClockSet()
        if (shouldShowNumber) {
            basic.showString("" + problemNumber)
            basic.pause(DURATION_OF_THE_ICON_IN_MILLISECONDS)
            basic.clearScreen()
        }
    }

    function showWaitingClockIfNeeded(): void {
        const shouldShowClock = !isClockSet()
        if (shouldShowClock) {
            basic.showLeds(`
                . # # # .
                # . # . #
                # . # # #
                # . . . #
                . # # # .
                `)
        }
    }

    function showIconAndClear(icon: IconNames): void {
        basic.showIcon(icon)
        basic.pause(DURATION_OF_THE_ICON_IN_MILLISECONDS)
        basic.clearScreen()
    }
}
