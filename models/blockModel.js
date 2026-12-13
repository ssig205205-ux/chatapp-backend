const mongoose = require("mongoose");

const blockSchema = new mongoose.Schema({
  blockerId: {
    type: String,
    required: true,
    index: true,
  },
  blockId: {
    type: String,
    required: true,
    index: true,
  },
});


const Block = mongoose.model("Block",blockSchema);
module.exports = Block;