#include "pxt.h"

// The simulator has no C++: it runs the body of the TypeScript function, which gives false.
// That is how the blocks know whether there can be a modem.
namespace modemSim7000 {
    //%
    bool isRealMicrobit() {
        return true;
    }
}
