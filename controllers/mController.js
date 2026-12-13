const Message = require("../models/massageModel");
const Room = require("../models/roomModel");
const Block = require("../models/blockModel");
const Group = require("../models/groupChatModel");

const saveMessage = async (senderId, roomId, massage) => {
  try {
    const newMessage = await Message.create({ senderId, roomId, massage });
    return newMessage;
  } catch (error) {
    throw new Error(error.message);
  }
};

const getAllMessages = async (req, res) => {
  const { userId } = req.user;
  try {
    const { roomId } = req.params;
    const room = await Room.findById(roomId);
    const groupRoom = await Group.findById(roomId);
    if (!room && !groupRoom) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (room) {
      const userId1 = userId;
      const userId2 =
        room.userOneID.toString() === userId
          ? room.userTwoID.toString()
          : room.userOneID.toString();
      const Blocked = await Block.findOne({
        $or: [
          {
            blockerId: userId1,
            blockId: userId2,
          },
          {
            blockerId: userId2,
            blockId: userId1,
          },
        ],
      });
      console.log("Blocked status:", Blocked);
      if (Blocked) {
        if (Blocked.blockId === userId1 && Blocked.blockerId === userId2) {
          return res
            .status(403)
            .json({ error: "You are blocked by this user" });
        } else if (
          Blocked.blockerId === userId1 &&
          Blocked.blockId === userId2
        ) {
          return res.status(403).json({ error: "You have blocked this user" });
        }
      }
    }

    console.log("No block found between users");
    console.log("Room ID:", roomId);
    const messages = await Message.find({ roomId }).sort({ createdAt: 1 });
    res.status(200).json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  saveMessage,
  getAllMessages,
};
