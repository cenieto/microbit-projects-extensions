/**
 * Real time of the computer, for programs that run in the simulator.
 */
//% color=#2E7DB2 icon="\uf017" block="Hora real"
namespace realTime {
    /**
     * Milliseconds since 1970-01-01, in UTC.
     *
     * In the simulator, U::now is a function that MakeCode already has (pxsim.U.now)
     * and reads the clock of the computer. On a real micro:bit it is the one in
     * hora-real.cpp, which gives 0: the board has no clock.
     */
    //% shim=U::now
    declare function readComputerClockInMilliseconds(): number;

    /**
     * La hora del ordenador, en segundos desde el 1 de enero de 1970 (UTC).
     * Solo funciona en el simulador: en la micro:bit de verdad vale 0.
     */
    //% blockId=real_time_in_seconds
    //% block="hora real"
    //% weight=100
    export function getUnixTimestampInSeconds(): number {
        return Math.floor(readComputerClockInMilliseconds() / 1000)
    }
}
