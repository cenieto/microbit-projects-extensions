/**
 * Sends measurements to ThingSpeak through the mobile network, with a SIM7000 modem.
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
    const CONNECTION_ANSWER_PREFIX = "+SAPBR:"
    const REQUEST_ANSWER_PREFIX = "+HTTPACTION:"
    const RESPONSE_BODY_PREFIX = "+HTTPREAD:"

    // The modem uses 99 to say that it does not know the signal.
    const UNKNOWN_SIGNAL = 99
    const SIGNAL_IN_THE_SIMULATOR = 20
    const CONNECTION_IS_OPEN = 1
    const REQUEST_SUCCEEDED = 200

    const PAUSE_BETWEEN_READINGS_IN_MILLISECONDS = 5
    const PAUSE_BETWEEN_TURNS_IN_MILLISECONDS = 50
    const PAUSE_BETWEEN_ATTEMPTS_IN_MILLISECONDS = 3000
    const DURATION_OF_THE_ICON_IN_MILLISECONDS = 1000
    const SHORT_WAIT_IN_MILLISECONDS = 2000
    const WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS = 85000
    const WAIT_FOR_THE_REQUEST_IN_MILLISECONDS = 125000
    const LONGEST_START_IN_MILLISECONDS = 120000
    // At 115200 baud, 5 ms are about 58 bytes: they fit, also with the echo of a long command.
    const SERIAL_BUFFER_SIZE_IN_BYTES = 250

    let accessPointNameOfTheSim = ""
    let isInternetOpen = false
    let isLastUploadCorrect = false
    let isSomeoneUsingTheModem = false

    /**
     * On the micro:bit this is the C++ function of modem-sim7000.cpp, which gives true.
     * The simulator has no C++ and runs this body.
     */
    //% shim=modemSim7000::isRealMicrobit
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
    //% blockId=modem_sim7000_start
    //% block="conectar el módem|APN %accessPointName|RX del módem en %modemRxPin|TX del módem en %modemTxPin"
    //% accessPointName.defl="APN_DE_LA_SIM"
    //% modemRxPin.defl=SerialPin.P15
    //% modemTxPin.defl=SerialPin.P14
    //% weight=100
    export function connect(accessPointName: string, modemRxPin: SerialPin, modemTxPin: SerialPin): void {
        accessPointNameOfTheSim = accessPointName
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
    //% blockId=modem_sim7000_is_connected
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
    //% blockId=modem_sim7000_signal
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
    //% blockId=modem_sim7000_send_to_thingspeak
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
    //% blockId=modem_sim7000_is_last_upload_correct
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
        isInternetOpen = isModemAnswering && askIfInternetIsOpen()
        const shouldOpen = isModemAnswering && !isInternetOpen
        if (shouldOpen) {
            sendAtCommand(`AT+SAPBR=3,1,"CONTYPE","GPRS"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
            sendAtCommand(`AT+SAPBR=3,1,"APN","${accessPointNameOfTheSim}"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
            sendAtCommand("AT+SAPBR=1,1", OK_ANSWER, WAIT_FOR_THE_CONNECTION_IN_MILLISECONDS)
            isInternetOpen = askIfInternetIsOpen()
        }
        return isInternetOpen
    }

    function closeInternet(): void {
        sendAtCommand("AT+SAPBR=0,1", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        isInternetOpen = false
    }

    function askIfInternetIsOpen(): boolean {
        const answer = sendAtCommand("AT+SAPBR=2,1", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        return __parseIsConnectionOpen(answer)
    }

    // ---------------------------------------------------------------- the request to ThingSpeak

    function uploadMeasurements(writeKey: string, measurements: string): boolean {
        // If a previous upload was cut, its service is still open. If not, the answer is an ERROR that does not matter.
        sendAtCommand("AT+HTTPTERM", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommand("AT+HTTPINIT", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommand(`AT+HTTPPARA="CID",1`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        // Without this header, ThingSpeak can reject the request with the error 406.
        sendAtCommand(`AT+HTTPPARA="CONTENT","application/x-www-form-urlencoded"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        sendAtCommand(`AT+HTTPPARA="URL","${THINGSPEAK_UPDATE_ADDRESS}?api_key=${writeKey}&${measurements}"`, OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const isUploadCorrect = makeRequestAndCheckIt()
        sendAtCommand("AT+HTTPTERM", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
        const shouldStartAgain = !isUploadCorrect
        if (shouldStartAgain) {
            // The next upload opens a new connection, in case this one no longer works.
            closeInternet()
        }
        return isUploadCorrect
    }

    function makeRequestAndCheckIt(): boolean {
        const requestAnswer = sendAtCommand("AT+HTTPACTION=0", REQUEST_ANSWER_PREFIX, WAIT_FOR_THE_REQUEST_IN_MILLISECONDS)
        const hasServerAccepted = __parseHttpStatus(requestAnswer) == REQUEST_SUCCEEDED
        if (hasServerAccepted) {
            // ThingSpeak answers with the number of the entry, or 0 if it has not saved it.
            const responseAnswer = sendAtCommand("AT+HTTPREAD", OK_ANSWER, SHORT_WAIT_IN_MILLISECONDS)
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

    /** '+SAPBR: 1,1,"10.0.0.1"' -> true: the second number says if the connection is open. */
    export function __parseIsConnectionOpen(answer: string): boolean {
        return findNumberAfter(answer, CONNECTION_ANSWER_PREFIX, 1, 0) == CONNECTION_IS_OPEN
    }

    /** "+HTTPACTION: 0,200,2" -> 200; 0 if there is no answer. */
    export function __parseHttpStatus(answer: string): number {
        return findNumberAfter(answer, REQUEST_ANSWER_PREFIX, 1, 0)
    }

    /** "+HTTPREAD: 2\r\n57\r\nOK" -> 57: the number is in the line after the prefix. */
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
