/**
 * Sends measurements to ThingSpeak through the mobile network, with an A7670 modem.
 *
 * The micro:bit talks to the modem by the serial port, with AT commands. The modem opens the
 * connection to the internet and makes the HTTP request. No other extension is needed.
 *
 * In the simulator there is no modem: the blocks answer as if everything went well, and what
 * would be sent is written in the console.
 */
//% color=#8A4FBF icon="\uf1eb" block="Módem"
namespace modem {
    const THINGSPEAK_UPDATE_ADDRESS = "http://api.thingspeak.com/update"
    const OK_ANSWER = "OK"
    const ERROR_ANSWER = "ERROR"
    const SIGNAL_ANSWER_PREFIX = "+CSQ:"
    const ACCESS_POINT_ANSWER_PREFIX = "+CGDCONT: 1,"
    const REGISTRATION_IN_4G_ANSWER_PREFIX = "+CEREG:"
    const REGISTRATION_IN_2G_ANSWER_PREFIX = "+CGREG:"
    const ACTIVE_CONNECTION_ANSWER = "+CGACT: 1,1"
    const REQUEST_ANSWER_PREFIX = "+HTTPACTION:"
    const RESPONSE_BODY_PREFIX = "+HTTPREAD:"
    // After the body, the modem says that there is nothing else to read.
    const END_OF_THE_RESPONSE = "+HTTPREAD: 0"

    // The modem uses 99 to say that it does not know the signal.
    const UNKNOWN_SIGNAL = 99
    const SIGNAL_IN_THE_SIMULATOR = 20
    const REGISTERED_AT_HOME = 1
    const REGISTERED_IN_ROAMING = 5
    const REQUEST_SUCCEEDED = 200
    // From 700 on, the number is not from the server: the modem has not been able to reach it.
    const FIRST_ERROR_OF_THE_MODEM = 700

    const PAUSE_BETWEEN_READINGS_IN_MILLISECONDS = 5
    const PAUSE_BETWEEN_TURNS_IN_MILLISECONDS = 50
    const PAUSE_BETWEEN_ATTEMPTS_IN_MILLISECONDS = 3000
    const DURATION_OF_THE_ICON_IN_MILLISECONDS = 1000
    const SHORT_WAIT_IN_MILLISECONDS = 2000
    const PAUSE_BETWEEN_NETWORK_CHECKS_IN_MILLISECONDS = 1000
    const LONGEST_NETWORK_SEARCH_IN_MILLISECONDS = 30000
    const WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS = 30000
    const WAIT_FOR_THE_REQUEST_IN_MILLISECONDS = 125000
    const LONGEST_START_IN_MILLISECONDS = 120000
    // At 115200 baud, 5 ms are about 58 bytes: they fit, also with the echo of a long command.
    const SERIAL_BUFFER_SIZE_IN_BYTES = 250

    let accessPointNameOfTheSim = ""
    let isAccessPointReady = false
    let isInternetOpen = false
    let isLastUploadCorrect = false
    let isSomeoneUsingTheModem = false

    /**
     * On the micro:bit this is the C++ function of modem-a7670.cpp, which gives true.
     * The simulator has no C++ and runs this body.
     */
    //% shim=modemA7670::isRealMicrobit
    function isRealMicrobit(): boolean {
        return false
    }

    /**
     * Prepara el módem y lo conecta a internet. Va en "al iniciar".
     * Dibuja una antena mientras espera: puede tardar un par de minutos. Después, un ✔ si se ha conectado o una ✖ si no.
     * @param accessPointName el APN de la tarjeta SIM
     * @param modemRxPin el pin de la micro:bit que va al RX del módem
     * @param modemTxPin el pin de la micro:bit que va al TX del módem
     */
    //% blockId=modem_a7670_start
    //% block="conectar el módem|APN %accessPointName|RX del módem en %modemRxPin|TX del módem en %modemTxPin"
    //% accessPointName.defl="APN_DE_LA_SIM"
    //% modemRxPin.defl=SerialPin.P15
    //% modemTxPin.defl=SerialPin.P14
    //% weight=100
    export function connect(accessPointName: string, modemRxPin: SerialPin, modemTxPin: SerialPin): void {
        accessPointNameOfTheSim = accessPointName
        isAccessPointReady = false
        const isRealBoard = isRealMicrobit()
        if (isRealBoard) {
            waitForMyTurn()
            showAntenna()
            serial.redirect(modemRxPin, modemTxPin, BaudRate.BaudRate115200)
            keepTryingToOpenInternet()
            finishTurn()
        } else {
            isInternetOpen = true
        }
        showResult(isInternetOpen)
    }

    /**
     * Dice si el módem está conectado a internet.
     */
    //% blockId=modem_a7670_is_connected
    //% block="el módem está conectado"
    //% weight=95
    export function isConnected(): boolean {
        const isRealBoard = isRealMicrobit()
        if (isRealBoard) {
            waitForMyTurn()
            prepareSerialPort()
            isInternetOpen = askIfInternetIsOpen()
            finishTurn()
        }
        return isInternetOpen
    }

    /**
     * La señal de la red de móviles, de 0 (nada) a 31 (muy buena). 99 si el módem no la sabe.
     */
    //% blockId=modem_a7670_signal
    //% block="señal del módem"
    //% weight=90
    export function getSignal(): number {
        const isRealBoard = isRealMicrobit()
        if (isRealBoard) {
            waitForMyTurn()
            prepareSerialPort()
            const signal = __parseSignal(sendAtCommand("AT+CSQ", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS))
            finishTurn()
            return signal
        }
        return SIGNAL_IN_THE_SIMULATOR
    }

    /**
     * Manda las medidas a ThingSpeak por la red de móviles. Si no hay conexión, intenta abrirla antes.
     * Puede tardar varios segundos. No mandes medidas con menos de 15 segundos entre una y otra.
     * @param writeKey la clave de escritura del canal (Write API Key)
     */
    //% blockId=modem_a7670_send_to_thingspeak
    //% block="enviar a ThingSpeak|clave de escritura %writeKey|campo 1 %field1|campo 2 %field2|campo 3 %field3|campo 4 %field4|campo 5 %field5"
    //% writeKey.defl="TU_CLAVE_DE_ESCRITURA"
    //% weight=85
    export function sendToThingSpeak(writeKey: string, field1: number, field2: number, field3: number, field4: number, field5: number): void {
        const measurements = `field1=${field1}&field2=${field2}&field3=${field3}&field4=${field4}&field5=${field5}`
        const isRealBoard = isRealMicrobit()
        if (isRealBoard) {
            waitForMyTurn()
            isLastUploadCorrect = openInternet() && uploadMeasurements(writeKey, measurements)
            finishTurn()
        } else {
            serial.writeLine("ThingSpeak: " + measurements)
            isLastUploadCorrect = true
        }
    }

    /**
     * Dice si ThingSpeak ha guardado las últimas medidas que mandaste.
     */
    //% blockId=modem_a7670_is_last_upload_correct
    //% block="el último envío ha llegado"
    //% weight=80
    export function hasLastUploadArrived(): boolean {
        return isLastUploadCorrect
    }

    // ---------------------------------------------------------------- the connection

    function keepTryingToOpenInternet(): void {
        const startInMilliseconds = input.runningTime()
        let shouldTryAgain = true
        while (shouldTryAgain) {
            openInternet()
            const isTooLate = input.runningTime() - startInMilliseconds > LONGEST_START_IN_MILLISECONDS
            shouldTryAgain = !isInternetOpen && !isTooLate
            if (shouldTryAgain) {
                basic.pause(PAUSE_BETWEEN_ATTEMPTS_IN_MILLISECONDS)
            }
        }
    }

    /** Opens the connection if it is not open yet. Returns whether it is open at the end. */
    function openInternet(): boolean {
        const isModemAnswering = prepareSerialPort()
        if (isModemAnswering) {
            prepareAccessPoint()
            waitUntilRegistered()
            isInternetOpen = askIfInternetIsOpen()
        } else {
            isInternetOpen = false
        }
        const shouldOpen = isModemAnswering && !isInternetOpen
        if (shouldOpen) {
            sendAtCommand("AT+CGACT=1,1", OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
            isInternetOpen = askIfInternetIsOpen()
        }
        return isInternetOpen
    }

    /**
     * The modem remembers the APN when it is switched off, and uses it when it enters the network.
     * That is why a new APN needs a restart of the radio. It is checked once for each "connect".
     */
    function prepareAccessPoint(): void {
        const shouldCheck = !isAccessPointReady
        if (shouldCheck) {
            const answer = sendAtCommand("AT+CGDCONT?", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
            isAccessPointReady = __hasAccessPoint(answer, accessPointNameOfTheSim)
            const shouldChange = !isAccessPointReady
            if (shouldChange) {
                const changeAnswer = sendAtCommand(`AT+CGDCONT=1,"IP","${accessPointNameOfTheSim}"`, OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
                isAccessPointReady = hasCompleteLineStartingWith(changeAnswer, OK_ANSWER)
                restartRadio()
            }
        }
    }

    /** Leaves the network and enters it again, like the airplane mode of a phone. */
    function restartRadio(): void {
        sendAtCommand("AT+CFUN=0", OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
        sendAtCommand("AT+CFUN=1", OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
        isInternetOpen = false
    }

    function waitUntilRegistered(): void {
        const startInMilliseconds = input.runningTime()
        let shouldKeepWaiting = !askIfRegistered()
        while (shouldKeepWaiting) {
            basic.pause(PAUSE_BETWEEN_NETWORK_CHECKS_IN_MILLISECONDS)
            const isTooLate = input.runningTime() - startInMilliseconds > LONGEST_NETWORK_SEARCH_IN_MILLISECONDS
            shouldKeepWaiting = !askIfRegistered() && !isTooLate
        }
    }

    /** The modem uses 4G and, where there is none, 2G. Each one has its own question. */
    function askIfRegistered(): boolean {
        const answerIn4G = sendAtCommand("AT+CEREG?", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const isIn4G = __parseIsRegistered(answerIn4G, REGISTRATION_IN_4G_ANSWER_PREFIX)
        if (isIn4G) {
            return true
        }
        const answerIn2G = sendAtCommand("AT+CGREG?", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        return __parseIsRegistered(answerIn2G, REGISTRATION_IN_2G_ANSWER_PREFIX)
    }

    function askIfInternetIsOpen(): boolean {
        const isRegistered = askIfRegistered()
        if (isRegistered) {
            const answer = sendAtCommand("AT+CGACT?", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
            return hasCompleteLineStartingWith(answer, ACTIVE_CONNECTION_ANSWER)
        }
        return false
    }

    // ---------------------------------------------------------------- the request to ThingSpeak

    function uploadMeasurements(writeKey: string, measurements: string): boolean {
        // If a previous upload was cut, its service is still open. If not, the answer is an ERROR that does not matter.
        sendAtCommand("AT+HTTPTERM", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommand("AT+HTTPINIT", OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
        // Without this header, ThingSpeak can reject the request with the error 406.
        sendAtCommand(`AT+HTTPPARA="CONTENT","application/x-www-form-urlencoded"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommand(`AT+HTTPPARA="URL","${THINGSPEAK_UPDATE_ADDRESS}?api_key=${writeKey}&${measurements}"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const requestAnswer = sendAtCommand("AT+HTTPACTION=0", REQUEST_ANSWER_PREFIX, WAIT_FOR_THE_REQUEST_IN_MILLISECONDS)
        const isUploadCorrect = checkResponse(requestAnswer)
        sendAtCommand("AT+HTTPTERM", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const httpStatus = __parseHttpStatus(requestAnswer)
        const isServerUnreachable = httpStatus == 0 || httpStatus >= FIRST_ERROR_OF_THE_MODEM
        if (isServerUnreachable) {
            // The next upload enters the network again, in case this connection no longer works.
            restartRadio()
        }
        return isUploadCorrect
    }

    function checkResponse(requestAnswer: string): boolean {
        const bodyLength = __parseBodyLength(requestAnswer)
        const hasServerAccepted = __parseHttpStatus(requestAnswer) == REQUEST_SUCCEEDED && bodyLength > 0
        if (hasServerAccepted) {
            // ThingSpeak answers with the number of the entry, or 0 if it has not saved it.
            const responseAnswer = sendAtCommand(`AT+HTTPREAD=0,${bodyLength}`, END_OF_THE_RESPONSE, SHORT_WAIT_IN_MILLISECONDS)
            return __parseEntryNumber(responseAnswer) > 0
        }
        return false
    }

    // ---------------------------------------------------------------- the serial port

    /** Two blocks at once (for example, in a button and in "forever") would mix their answers. */
    function waitForMyTurn(): void {
        let shouldWait = isSomeoneUsingTheModem
        while (shouldWait) {
            basic.pause(PAUSE_BETWEEN_TURNS_IN_MILLISECONDS)
            shouldWait = isSomeoneUsingTheModem
        }
        isSomeoneUsingTheModem = true
    }

    function finishTurn(): void {
        isSomeoneUsingTheModem = false
    }

    /** It is done every time because the modem forgets it if it restarts. Returns whether it answers. */
    function prepareSerialPort(): boolean {
        serial.setRxBufferSize(SERIAL_BUFFER_SIZE_IN_BYTES)
        // The first command lets the modem find out the speed. ATE0: do not repeat what it receives.
        sendAtCommand("AT", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const answer = sendAtCommand("ATE0", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        return hasCompleteLineStartingWith(answer, OK_ANSWER)
    }

    /**
     * Writes an AT command and returns everything that the modem answers until a complete line
     * with the wanted text or an error arrives, or the time runs out.
     */
    function sendAtCommand(command: string, lastLineText: string, longestWaitInMilliseconds: number): string {
        serial.readString()
        serial.writeString(command + "\r\n")
        const startInMilliseconds = input.runningTime()
        let receivedText = ""
        let shouldKeepReading = true
        while (shouldKeepReading) {
            basic.pause(PAUSE_BETWEEN_READINGS_IN_MILLISECONDS)
            receivedText = receivedText + serial.readString()
            const isAnswerComplete = hasCompleteLineStartingWith(receivedText, lastLineText)
                || hasError(receivedText)
            const isTooLate = input.runningTime() - startInMilliseconds > longestWaitInMilliseconds
            shouldKeepReading = !isAnswerComplete && !isTooLate
        }
        return receivedText
    }

    function hasCompleteLineStartingWith(text: string, lineStart: string): boolean {
        const lines = text.split("\n")
        // The last piece has no line ending yet: it may still be arriving.
        for (let lineIndex = 0; lineIndex < lines.length - 1; lineIndex++) {
            const isWantedLine = lines[lineIndex].indexOf(lineStart) == 0
            if (isWantedLine) {
                return true
            }
        }
        return false
    }

    /** The error can be "ERROR" or, with its cause, "+CME ERROR: operation not allowed". */
    function hasError(text: string): boolean {
        const errorPosition = text.indexOf(ERROR_ANSWER)
        const hasErrorText = errorPosition >= 0
        // The line must be complete, so that its rest does not get into the next answer.
        return hasErrorText && text.substr(errorPosition).indexOf("\n") >= 0
    }

    // ---------------------------------------------------------------- understanding the answers
    // These functions are public only so that they can be tested: the simulator has no serial input.

    /** "+CSQ: 18,99" -> 18; 99 if there is no answer. */
    export function __parseSignal(answer: string): number {
        return findNumberAfter(answer, SIGNAL_ANSWER_PREFIX, 0, UNKNOWN_SIGNAL)
    }

    /** '+CGDCONT: 1,"IP","my.apn",...' -> true if it is the wanted APN; capital letters do not matter. */
    export function __hasAccessPoint(answer: string, accessPointName: string): boolean {
        const linePosition = answer.indexOf(ACCESS_POINT_ANSWER_PREFIX)
        const hasLine = linePosition >= 0
        if (hasLine) {
            const line = answer.substr(linePosition).split("\n")[0]
            return line.toLowerCase().indexOf(`,"${accessPointName.toLowerCase()}"`) >= 0
        }
        return false
    }

    /** "+CEREG: 0,1" -> true: the second number is 1 (network of the SIM) or 5 (another one, roaming). */
    export function __parseIsRegistered(answer: string, prefix: string): boolean {
        const registration = findNumberAfter(answer, prefix, 1, 0)
        return registration == REGISTERED_AT_HOME || registration == REGISTERED_IN_ROAMING
    }

    /** "+HTTPACTION: 0,200,2" -> 200; 0 if there is no answer. */
    export function __parseHttpStatus(answer: string): number {
        return findNumberAfter(answer, REQUEST_ANSWER_PREFIX, 1, 0)
    }

    /** "+HTTPACTION: 0,200,2" -> 2, the length of what the server answers; 0 if there is no answer. */
    export function __parseBodyLength(answer: string): number {
        return findNumberAfter(answer, REQUEST_ANSWER_PREFIX, 2, 0)
    }

    /** "OK\r\n\r\n+HTTPREAD: 2\r\n57\r\n+HTTPREAD: 0" -> 57: the number is in the line after the prefix. */
    export function __parseEntryNumber(answer: string): number {
        const lines = answer.split("\n")
        for (let lineIndex = 0; lineIndex < lines.length - 1; lineIndex++) {
            const isPrefixLine = lines[lineIndex].indexOf(RESPONSE_BODY_PREFIX) == 0
            if (isPrefixLine) {
                return parseNumberOr(lines[lineIndex + 1], 0)
            }
        }
        return 0
    }

    function findNumberAfter(answer: string, prefix: string, numberPosition: number, valueIfMissing: number): number {
        const prefixPosition = answer.indexOf(prefix)
        const hasPrefix = prefixPosition >= 0
        if (hasPrefix) {
            const line = answer.substr(prefixPosition + prefix.length).split("\n")[0]
            const pieces = line.split(",")
            const hasNumber = pieces.length > numberPosition
            if (hasNumber) {
                return parseNumberOr(pieces[numberPosition], valueIfMissing)
            }
        }
        return valueIfMissing
    }

    function parseNumberOr(text: string, valueIfMissing: number): number {
        const value = parseInt(text)
        const isMissing = isNaN(value)
        return isMissing ? valueIfMissing : value
    }

    // ---------------------------------------------------------------- the lights

    function showAntenna(): void {
        basic.showLeds(`
            # . # . #
            # . # . #
            . # # # .
            . . # . .
            . . # . .
            `)
    }

    function showResult(isCorrect: boolean): void {
        const icon = isCorrect ? IconNames.Yes : IconNames.No
        basic.showIcon(icon)
        basic.pause(DURATION_OF_THE_ICON_IN_MILLISECONDS)
        basic.clearScreen()
    }
}
