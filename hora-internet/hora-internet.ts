/**
 * Real time in UTC, as a Unix timestamp. Who is asked depends on what the micro:bit is
 * connected to:
 *
 * - Simulator: the clock of the computer.
 * - USB cable: the program estacion-thingspeak, which writes lines like "hora:1798101720".
 * - Wifi: an internet time service (NTP), with the AT commands of the ESP8266.
 * - Modem: an internet time service (NTP), with the AT commands of the SIM7000.
 *
 * The micro:bit keeps counting from the last answer, and forgets it when it is switched off.
 * No other extension is needed: the AT commands are written to the serial port.
 */
//% color=#2E7DB2 icon="\uf017" block="Hora de internet"
namespace internetTime {
    const TIME_SERVER = "pool.ntp.org"
    const USB_MESSAGE_PREFIX = "hora:"
    const WIFI_ANSWER_PREFIX = "+CIPSNTPTIME:"
    const MODEM_ANSWER_PREFIX = "+CNTP:"
    const WIFI_CONNECTED_ANSWER = "WIFI GOT IP"
    const ERROR_ANSWER = "ERROR"
    const FAIL_ANSWER = "FAIL"
    const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    // Before it gets the time, the wifi module answers with a date of 1970.
    const FIRST_YEAR_THAT_CAN_BE_RIGHT = 2025
    const SECONDS_PER_DAY = 86400

    const WIFI_CONNECTION_ATTEMPTS = 3
    const WAIT_FOR_THE_WIFI_CONNECTION_IN_MILLISECONDS = 20000
    const WIFI_ATTEMPTS = 10
    const PAUSE_BETWEEN_CHECKS_IN_MILLISECONDS = 20
    const PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS = 1000
    const SHORT_WAIT_IN_MILLISECONDS = 2000
    const WAIT_FOR_THE_MODEM_NETWORK_IN_MILLISECONDS = 85000
    const WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS = 65000
    const DURATION_OF_THE_ICON_IN_MILLISECONDS = 1000
    // An answer of the modem does not fit in the 20 bytes that the micro:bit has by default.
    const SERIAL_BUFFER_SIZE_IN_BYTES = 128

    let receivedTimestampInSeconds = 0
    let runningTimeOfTheAnswerInMilliseconds = 0
    let sendAtCommand: (command: string, answerPrefix: string, longestWaitInMilliseconds: number) => string = sendAtCommandThroughSerialPort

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
     * Conecta al wifi la placa que lleva la micro:bit (ESP8266, como la IoT:bit). Va en "al iniciar".
     * La micro:bit sola no tiene wifi. Si no lo consigue, enseña una ✖.
     * @param networkName el nombre de la red wifi, igual que sale en el móvil
     * @param networkPassword la clave de la red wifi
     * @param transmitPin el pin por el que la micro:bit le habla a la placa
     * @param receivePin el pin por el que la micro:bit escucha a la placa
     */
    //% blockId=internet_time_connect_wifi
    //% block="conectar al wifi|red %networkName|clave %networkPassword||TX %transmitPin|RX %receivePin"
    //% networkName.defl="NOMBRE_WIFI"
    //% networkPassword.defl="CLAVE_WIFI"
    //% transmitPin.defl=SerialPin.P8
    //% receivePin.defl=SerialPin.P12
    //% expandableArgumentMode="toggle"
    //% inlineInputMode=external
    //% weight=87
    export function connectWifi(networkName: string, networkPassword: string, transmitPin: SerialPin = SerialPin.P8, receivePin: SerialPin = SerialPin.P12): void {
        const isSimulator = isRunningInSimulator()
        if (!isSimulator) {
            serial.redirect(transmitPin, receivePin, BaudRate.BaudRate115200)
            serial.setRxBufferSize(SERIAL_BUFFER_SIZE_IN_BYTES)
            showWaitingClockIfNeeded()
            const isConnected = tryToConnectWifi(networkName, networkPassword)
            if (!isConnected) {
                showIconAndClear(IconNames.No)
            }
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
     * Pone en hora la micro:bit con un servicio de internet, por el módem SIM7000.
     * Antes hay que encender el módem y redirigir el puerto serie a sus pines.
     * Si no lo consigue, enseña una ✖ y sigue con la hora que tenía.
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
        }
    }

    /**
     * Sends the AT commands with the function of another extension instead of writing them
     * directly. It is needed when that extension already reads the serial port, because
     * two readers would take pieces of the answer from each other. With the one of ELECFREAKS:
     * internetTime.useAtCommandsFrom(ESP8266_IoT.sendRequest)
     * @param sender sends a command and returns the line of the answer that has the prefix
     */
    export function useAtCommandsFrom(sender: (command: string, answerPrefix: string, longestWaitInMilliseconds: number) => string): void {
        sendAtCommand = sender
    }

    // ---------------------------------------------------------------- the three connections

    function listenToTheComputer(): void {
        serial.onDataReceived(serial.delimiters(Delimiters.NewLine), function () {
            const line = serial.readUntil(serial.delimiters(Delimiters.NewLine))
            keepTimestampIfValid(__parseUsbMessage(line))
        })
    }

    function tryToConnectWifi(networkName: string, networkPassword: string): boolean {
        // Without the echo, the module does not repeat the name and the password in its answers.
        sendAtCommandThroughSerialPort("ATE0", "OK", SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommandThroughSerialPort("AT+CWMODE=1", "OK", SHORT_WAIT_IN_MILLISECONDS)
        const command = `AT+CWJAP="${__escapeAtText(networkName)}","${__escapeAtText(networkPassword)}"`
        let isConnected = false
        let attemptsLeft = WIFI_CONNECTION_ATTEMPTS
        let shouldTryAgain = true
        while (shouldTryAgain) {
            const answer = sendAtCommandThroughSerialPort(command, WIFI_CONNECTED_ANSWER, WAIT_FOR_THE_WIFI_CONNECTION_IN_MILLISECONDS)
            isConnected = answer.length > 0
            attemptsLeft += -1
            shouldTryAgain = !isConnected && attemptsLeft > 0
        }
        return isConnected
    }

    function askWifiForTheTime(): number {
        // Time zone 0: the answer is in UTC.
        sendAtCommand(`AT+CIPSNTPCFG=1,0,"${TIME_SERVER}"`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        let timestampInSeconds = 0
        let attemptsLeft = WIFI_ATTEMPTS
        let shouldAskAgain = true
        while (shouldAskAgain) {
            basic.pause(PAUSE_BETWEEN_WIFI_ATTEMPTS_IN_MILLISECONDS)
            const answer = sendAtCommand("AT+CIPSNTPTIME?", WIFI_ANSWER_PREFIX, SHORT_WAIT_IN_MILLISECONDS)
            timestampInSeconds = __parseWifiAnswer(answer)
            attemptsLeft += -1
            shouldAskAgain = timestampInSeconds == 0 && attemptsLeft > 0
        }
        return timestampInSeconds
    }

    function askModemForTheTime(accessPointName: string): number {
        serial.setRxBufferSize(SERIAL_BUFFER_SIZE_IN_BYTES)
        sendAtCommand(`AT+SAPBR=3,1,"APN","${accessPointName}"`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        // If the connection is already open, the modem answers ERROR, and it can be used.
        sendAtCommand("AT+SAPBR=1,1", "OK", WAIT_FOR_THE_MODEM_NETWORK_IN_MILLISECONDS)
        // Time zone 0: the answer is in UTC. Connection 1, and the time goes in the answer.
        sendAtCommand(`AT+CNTP="${TIME_SERVER}",0,1,1`, "OK", SHORT_WAIT_IN_MILLISECONDS)
        const answer = sendAtCommand("AT+CNTP", MODEM_ANSWER_PREFIX, WAIT_FOR_THE_MODEM_TIME_IN_MILLISECONDS)
        return __parseModemAnswer(answer)
    }

    /**
     * Writes an AT command and waits for the line of the answer that has a prefix.
     * Returns "" if the answer is an error or does not arrive.
     */
    function sendAtCommandThroughSerialPort(command: string, answerPrefix: string, longestWaitInMilliseconds: number): string {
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
                || findCompleteLine(receivedText, FAIL_ANSWER).length > 0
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

    /** In an AT command, a backslash goes before the quotes, the commas and the backslashes of a text. */
    export function __escapeAtText(text: string): string {
        let escapedText = ""
        for (let position = 0; position < text.length; position++) {
            const character = text.charAt(position)
            const isSpecialCharacter = character == "\"" || character == "," || character == "\\"
            escapedText = escapedText + (isSpecialCharacter ? "\\" + character : character)
        }
        return escapedText
    }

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

    function findTextAfter(answer: string, prefix: string): string {
        // The extension of ELECFREAKS returns null when there is no answer.
        const safeAnswer = answer || ""
        const prefixPosition = safeAnswer.indexOf(prefix)
        const hasPrefix = prefixPosition >= 0
        if (hasPrefix) {
            return safeAnswer.substr(prefixPosition + prefix.length)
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
        const isValid = year >= FIRST_YEAR_THAT_CAN_BE_RIGHT && month >= 1 && month <= 12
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
