
const User = require("../models/userModel");
const Room = require("../models/roomModel");
const Massage = require("../models/massageModel");
const Groups = require("../models/groupChatModel");
const Block = require("../models/blockModel");

const onlineUsers = new Map();

module.exports = (io) => {
  io.on("connection", async (socket) => {
    console.log("User connected:", socket.id);

    try {
      const userID = socket.user.userId.toString();

      socket.join(userID);

      // =========================================
      // ONLINE CONNECTION TRACKING
      // =========================================

      let userSockets = onlineUsers.get(userID);

      const isFirstConnection = !userSockets;

      if (!userSockets) {
        userSockets = new Set();
        onlineUsers.set(userID, userSockets);
      }

      userSockets.add(socket.id);

      console.log("Online users:", [...onlineUsers.keys()]);

      // =========================================
      // FIND FRIENDS
      // =========================================

      const roomlist = await Room.find({
        $or: [
          { userOneID: userID },
          { userTwoID: userID },
        ],
      });

      const friend = [];

      roomlist.forEach((room) => {
        const userOne = room.userOneID.toString();
        const userTwo = room.userTwoID.toString();

        const friendID =
          userOne === userID ? userTwo : userOne;

        if (!friend.includes(friendID)) {
          friend.push(friendID);
        }
      });

      console.log("Friends:", friend);

      // =========================================
      // SEND EXISTING ONLINE FRIENDS TO NEW USER
      // =========================================

      const onlineFriends = friend
        .filter((friendID) => onlineUsers.has(friendID))
        .map((friendID) => ({
          userID: friendID,
          status: true,
        }));

      socket.emit("sendOnlinedUsers", onlineFriends);

      // =========================================
      // NOTIFY FRIENDS THAT USER IS ONLINE
      // =========================================

      if (isFirstConnection) {
        friend.forEach((friendID) => {
          io.to(friendID).emit("onlineStatus", {
            userID,
            status: true,
          });
        });
      }

      // =========================================
      // JOIN ROOM
      // =========================================

      socket.on("joinRoom", async (roomId) => {
        try {
          const room = await Room.findById(roomId);
          const group = room ? null : await Groups.findById(roomId);

          if (!room && !group) {
            console.log("Room or group not found:", roomId);
            return;
          }

          socket.join(roomId);

          console.log(
            `User ${userID} joined room ${roomId}`
          );
        } catch (error) {
          console.error("Join room error:", error.message);
        }
      });

      // =========================================
      // SEND MESSAGE
      // =========================================

      socket.on("send-message", async (data) => {
        try {
          const { roomId, senderId, message } = data;

          // Never trust a client-supplied sender ID.
          if (
            !roomId ||
            !senderId ||
            !message ||
            senderId.toString() !== userID
          ) {
            console.log("Invalid message data:", data);
            return;
          }

          const senderName = await User.findById(senderId)
            .select("name");

          if (!senderName) return;

          const roomSearch = await Room.findById(roomId);

          if (roomSearch) {
            const userId1 = userID;

            const userId2 =
              roomSearch.userOneID.toString() === userID
                ? roomSearch.userTwoID.toString()
                : roomSearch.userOneID.toString();

            const blocked = await Block.findOne({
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

            if (blocked) {
              console.log("Message blocked.");
              return;
            }
          }

          const massage = await Massage.create({
            senderId: userID,
            roomId,
            massage: message,
            senderName: senderName.name,
          });

          io.to(roomId).emit("receive-message", {
            senderId: userID,
            massage: message,
            roomId,
            senderName: senderName.name,
          });

          // =========================================
          // UPDATE PRIVATE ROOM
          // =========================================

          if (roomSearch) {
            const updatedRoom = await Room.findByIdAndUpdate(
              roomId,
              { latestMessage: massage._id },
              { new: true }
            ).populate("latestMessage");

            if (updatedRoom) {
              io.to(updatedRoom.userOneID.toString())
                .emit("room-update", updatedRoom);

              io.to(updatedRoom.userTwoID.toString())
                .emit("room-update", updatedRoom);
            }
          }

          // =========================================
          // UPDATE GROUP
          // =========================================

          else {
            const group = await Groups.findById(roomId);

            if (group) {
              const updatedGroup =
                await Groups.findByIdAndUpdate(
                  roomId,
                  { latestMessage: massage._id },
                  { new: true }
                ).populate("latestMessage");

              if (updatedGroup) {
                updatedGroup.member.forEach((member) => {
                  io.to(member.userID.toString())
                    .emit("group-update", updatedGroup);
                });
              }
            }
          }

        } catch (error) {
          console.error("Send message error:", error.message);
        }
      });

      // =========================================
      // CHECK ONLINE FRIENDS
      // =========================================

      socket.on("isUserOnline", () => {
        const onlineFriends = friend
          .filter((friendID) => onlineUsers.has(friendID))
          .map((friendID) => ({
            userID: friendID,
            status: true,
          }));

        socket.emit("sendOnlinedUsers", onlineFriends);
      });

      // =========================================
      // DISCONNECT
      // =========================================

      socket.on("disconnect", () => {
        const userSockets = onlineUsers.get(userID);

        if (!userSockets) return;

        userSockets.delete(socket.id);

        // Other browsers/devices are still connected.
        if (userSockets.size > 0) {
          console.log(
            "User still online:",
            userID,
            "Connections:",
            userSockets.size
          );

          return;
        }

        // No connections remain.
        onlineUsers.delete(userID);

        console.log("User offline:", userID);

        friend.forEach((friendID) => {
          io.to(friendID).emit(
            "statusOffline",
            userID
          );
        });

        console.log("Online users:", [...onlineUsers.keys()]);
      });

    } catch (error) {
      console.error("Socket connection error:", error);

      socket.disconnect(true);
    }
  });
};
