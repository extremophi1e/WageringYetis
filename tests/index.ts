const env = process.env as Record<string, string | undefined>;
env.NODE_ENV = "test";

require("./game.test");
require("./tiles.test");
require("./room.test");
require("./player.test");
require("./handlers.test");
require("./server-index.test");
require("./types.test");
require("./state.test");
