#include "pxt.h"

// The simulator has its own U::now, which reads the clock of the computer.
// This one is for the real micro:bit, which has no clock: without it, a program
// with the "hora real" block could not be downloaded to the board.
namespace U {
    //%
    int now() {
        return 0;
    }
}
