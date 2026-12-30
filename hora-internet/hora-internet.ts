/**
 * Real time in UTC, as a Unix timestamp. Who is asked depends on what the micro:bit is
 * connected to:
 *
 * - Simulator: the clock of the computer.
 * - USB cable: the program estacion-thingspeak, which writes lines like "hora:1798101720".
 * - Wifi: an internet time service (NTP), with the AT commands of the ESP8266. Another
 *   extension connects the wifi before, for example ESP8266_IoT of ELECFREAKS.
 * - Modem: an internet time service (NTP), with the AT commands of the A7670.
 *   Another extension connects the modem before, for example modem-a7670.
 *
 * The micro:bit keeps counting from the last answer, and forgets it when it is switched off.
 */
//% color=#2E7DB2 icon="\uf017" block="Hora de internet"
namespace internetTime {
    const TIME_SERVER = "pool.ntp.org"
    const USB_MESSAGE_PREFIX = "hora:"
    const WIFI_ANSWER_PREFIX = "+CIPSNTPTIME:"
    const MODEM_ANSWER_PREFIX = "+CNTP:"
    const MODEM_CLOCK_PREFIX = "+CCLK:"
    const ERROR_ANSWER = "ERROR"
    const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    // Before it gets the time, the wifi module answers with a date of 1970.
    const FIRST_YEAR_THAT_CAN_BE_RIGHT = 2025
    // The modem writes the year with two numbers. Before it gets the time, it is "70", from 1970.
    const FIRST_YEAR_THAT_CANNOT_BE_RIGHT = 2070
    const SECONDS_PER_QUARTER_OF_AN_HOUR = 900
    const SECONDS_PER_DAY = 86400
    // "08:42:00"
    const LENGTH_OF_THE_TIME = 8

    const WIFI_ATTEMPTS = 10
    const PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS = 1000
    // Nothing else runs in the micro:bit during this wait. The wifi module answers much sooner.
    const LONGEST_WAIT_WITHOUT_PAUSES_IN_MILLISECONDS = 500
    const WAIT_BETWEEN_READINGS_IN_MICROSECONDS = 1000
    const PAUSE_BETWEEN_CHECKS_IN_MILLISECONDS = 20
    const SHORT_WAIT_IN_MILLISECONDS = 2000
    const WAIT_FOR_THE_MODEM_CONNECTION_IN_MILLISECONDS = 30000
    const WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS = 65000
    const DURATION_OF_THE_ICON_IN_MILLISECONDS = 1000
    // An answer of the modem does not fit in the 20 bytes that the micro:bit has by default.
    const SERIAL_BUFFER_SIZE_IN_BYTES = 128

    let receivedTimestampInSeconds = 0
    let runningTimeOfTheAnswerInMilliseconds = 0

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
     * Antes hay que conectar el wifi. Si no lo consigue, enseña una ✖ y sigue con la hora que tenía.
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
        }
    }

    /**
     * Pone en hora la micro:bit con un servicio de internet, por el módem A7670.
     * Antes hay que conectar el módem. Si no lo consigue, enseña una ✖ y sigue con la hora que tenía.
     */
    //% blockId=internet_time_set_clock_from_modem
    //% block="poner en hora por el módem"
    //% weight=80
    export function setClockFromModem(): void {
        const isSimulator = isRunningInSimulator()
        if (!isSimulator) {
            const wasClockSet = isClockSet()
            showWaitingClockIfNeeded()
            const timestampInSeconds = askModemForTheTime()
            finishSettingClock(timestampInSeconds, wasClockSet)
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
        // Time zone 0: the answer is in UTC. It is sent every time because the extension of
        // ELECFREAKS sets the time zone of China whenever it starts the wifi module.
        sendCommandToSharedSerialPort(`AT+CIPSNTPCFG=1,0,"${TIME_SERVER}"`)
        let timestampInSeconds = 0
        let attemptsLeft = WIFI_ATTEMPTS
        let shouldAskAgain = true
        while (shouldAskAgain) {
            basic.pause(PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS)
            const answer = sendCommandToSharedSerialPort("AT+CIPSNTPTIME?")
            timestampInSeconds = __parseWifiAnswer(findCompleteLine(answer, WIFI_ANSWER_PREFIX))
            attemptsLeft += -1
            shouldAskAgain = timestampInSeconds == 0 && attemptsLeft > 0
        }
        return timestampInSeconds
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

    /** The modem puts its own clock right with the time service, and then the clock is read. */
    function askModemForTheTime(): number {
        serial.setRxBufferSize(SERIAL_BUFFER_SIZE_IN_BYTES)
        // If there was no network when the modem was connected, the connection is opened now.
        // If it is already open, this changes nothing.
        sendAtCommand("AT+CGACT=1,1", "OK", WAIT_FOR_THE_MODEM_CONNECTION_IN_MILLISECONDS)
        // The mobile network must not change the clock of the modem in the meantime.
        sendAtCommand("AT+CTZU=0", "OK", SHORT_WAIT_IN_MILLISECONDS)
        // Time zone 0: the clock of the modem is in UTC.
        sendAtCommand(`AT+CNTP="${TIME_SERVER}",0`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        const answer = sendAtCommand("AT+CNTP", MODEM_ANSWER_PREFIX, WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS)
        const isModemClockRight = __parseIsModemClockRight(answer)
        if (isModemClockRight) {
            return __parseModemClock(sendAtCommand("AT+CCLK?", MODEM_CLOCK_PREFIX, SHORT_WAIT_IN_MILLISECONDS))
        }
        return 0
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

    /** "+CNTP: 0" -> true; any other number is an error. */
    export function __parseIsModemClockRight(answer: string): boolean {
        return parseInt(findTextAfter(answer, MODEM_ANSWER_PREFIX)) == 0
    }

    /**
     * '+CCLK: "26/12/24,08:42:00+00"' -> 1798101720; 0 if there is no valid time.
     * The end is the time zone, in quarters of an hour: "09:42:00+04" is the same moment.
     */
    export function __parseModemClock(answer: string): number {
        const quotedPieces = findTextAfter(answer, MODEM_CLOCK_PREFIX).split("\"")
        const hasTime = quotedPieces.length >= 3
        if (hasTime) {
            const dateAndTime = quotedPieces[1].split(",")
            const dateNumbers = dateAndTime[0].split("/")
            const hasDateAndTime = dateAndTime.length == 2 && dateNumbers.length == 3
            if (hasDateAndTime) {
                const timeText = dateAndTime[1].substr(0, LENGTH_OF_THE_TIME)
                const localTimestampInSeconds = buildTimestampOrZero(2000 + numberOrZero(dateNumbers[0]), numberOrZero(dateNumbers[1]), numberOrZero(dateNumbers[2]), timeText)
                const hasValidTimestamp = localTimestampInSeconds > 0
                if (hasValidTimestamp) {
                    return localTimestampInSeconds - parseTimeZoneInSeconds(dateAndTime[1].substr(LENGTH_OF_THE_TIME))
                }
            }
        }
        return 0
    }

    /** "+04" -> 3600; "-04" -> -3600. */
    function parseTimeZoneInSeconds(timeZoneText: string): number {
        const isBehindUtc = timeZoneText.charAt(0) == "-"
        const quartersOfAnHour = numberOrZero(timeZoneText.substr(1))
        const differenceInSeconds = quartersOfAnHour * SECONDS_PER_QUARTER_OF_AN_HOUR
        return isBehindUtc ? -differenceInSeconds : differenceInSeconds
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
        const isValid = year >= FIRST_YEAR_THAT_CAN_BE_RIGHT && year < FIRST_YEAR_THAT_CANNOT_BE_RIGHT && month >= 1 && month <= 12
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
