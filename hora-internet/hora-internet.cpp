#include "pxt.h"

// The simulator has its own U::now, which reads the clock of the computer.
// This one is for the real micro:bit and gives 0: that is how the blocks know that
// they are not running in the simulator.
namespace U {
    //%
    int now() {
        return 0;
    }
}
