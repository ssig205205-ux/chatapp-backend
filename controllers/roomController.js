const Room = require("../models/roomModel");
const User = require("../models/userModel");
const Groups = require("../models/groupChatModel");
const Block = require("../models/blockModel");

const findRooms = async (req, res) => {
  const { userId } = req.body;
  try {
    const rooms = await Room.find({
      $or: [{ userOneID: userId }, { userTwoID: userId }],
    }).populate("latestMessage");

    const blocked = await Block.find({ blockId: userId });
    console.log(blocked);
    const updatedRoom = [];
    for (let i = 0; i < rooms.length; i++) {
      const userId1 = userId;
      const userId2 =
        rooms[i].userOneID.toString() === userId
          ? rooms[i].userTwoID.toString()
          : rooms[i].userOneID.toString();
      const isBlocked = blocked.some(
        (block) =>
          block.blockerId.toString() === userId2 &&
          block.blockId.toString() === userId1,
      );
      if (!isBlocked) {
        updatedRoom.push(rooms[i]);
      }
    }

    res.status(200).json(updatedRoom);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const createRoom = async (req, res) => {
  const { userOneID, userTwoID } = req.body;
  if (userOneID === userTwoID) {
    throw new Error("you can not create room with youself ");
  }
  const userOne = await User.findById(userOneID);
  const userTwo = await User.findById(userTwoID);
  const existingRoom = await Room.findOne({
    $or: [
      { userOneID: userOne, userTwoID: userTwo },
      { userOneID: userTwo, userTwoID: userOne },
    ],
  });
  if (existingRoom) {
    return res.status(400).json({ message: "Room already exists" });
  }
  const RoomName = `${userOne.name}&${userTwo.name}`;
  

  try {
    const room = await Room.create({
      userOneID,
      userTwoID,
      roomName: RoomName,
    });
    res.status(201).json(room);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const findUser = async (req, res) => {
  const { email } = req.body;
  const { userId, name } = req.user;

  const userCheck = await User.findOne({ email }).select("-password");
  if (!userCheck) {
    return res.status(404).json({ message: "User not found" });
  }
  const userId2 = userCheck._id;
  const userId1 = userId;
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
  if (Blocked) {
    if (
      Blocked.blockId === userId1 &&
      Blocked.blockerId === userId2.toString()
    ) {
      return res.status(403).json({ error: "You are blocked by this user" });
    } else if (
      Blocked.blockerId === userId1 &&
      Blocked.blockId === userId2.toString()
    ) {
      return res
        .status(403)
        .json({ error: "You have blocked this user", user: userCheck });
    }
  }

  try {
    const user = await User.findOne({ email }).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const findedUser = user._id;
    if (findedUser.toString() === userId) {
      return res
        .status(422)
        .json({ message: "you cannot enter your own email" });
    }
    const existingRoom = await Room.findOne({
    $or: [
      { userOneID: userId, userTwoID: findedUser },
      { userOneID: findedUser, userTwoID: userId },
    ],
  });
  if(existingRoom){
     return res
        .status(400)
        .json({ message: "This room is already existed" });
  }

    res.status(200).json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const createGroup = async (req, res) => {
  console.log(req.body);
  const { roomName, members } = req.body;
  const memberList = [];
  if (!roomName && !members) {
    throw new Error("data needed");
  }
  for (let i = 0; i < members.length; i++) {
    memberList.push({ userID: members[i] });
  }

  try {
    const createGroup = await Groups.create({
      roomName,
      member: [...memberList],
    });
    res.status(201).json(createGroup);
  } catch (error) {
    console.log(error);
    res.status(400).json(error);
  }
};

const findGroups = async (req, res) => {
  const { userId } = req.user;
  if (!userId) {
    throw new Error("roomId is required");
  }
  try {
    const groups = await Groups.find({
      "member.userID": userId,
    }).populate("latestMessage");
    res.status(201).json(groups);
  } catch (error) {
    console.log(error);
    res.status(400).json(error);
  }
};

const GroupMemberUpdate = async (req, res) => {
  const { groupId, userId } = req.body;

  if (!groupId || !userId) {
    throw new Error("groupId and userId are required");
  }
  const user = await User.findById(userId);
  const group = await Groups.findById(groupId);

  if (!user || !group) {
    throw new Error("User or group not found");
  }
  try {
    const updateGroup = await Groups.findByIdAndUpdate(
      groupId,
      {
        $addToSet: {
          member: {
            userID: userId,
          },
        },
      },
      { returnDocument: "after" },
    );
    res.status(201).json(updateGroup);
  } catch (error) {
    console.log(error);
  }
};
const removeGroupMember = async (req, res) => {
  const { groupId } = req.params;
  const { userId } = req.user;
  if (!groupId) {
    throw new Error("groupId is are required");
  }
  const user = await User.findById(userId);
  const group = await Groups.findById(groupId);

  if (!user || !group) {
    throw new Error("User or group not found");
  }
  try {
    const updatedGroup = await Groups.findByIdAndUpdate(
      groupId,
      {
        $pull: {
          member: {
            userID: userId,
          },
        },
      },
      {
        returnDocument: "after",
      },
    );

    res.status(200).json(updatedGroup);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Server Error" });
  }
};

const groupMember = async (req, res) => {
  const { groupId } = req.params;
  try {
    const group = await Groups.findById(groupId).populate({
      path: "member.userID",
      select: "-password",
    });

    if (!group) {
      throw new Error("room is not exist or id is wrong");
    }
    const { member } = group;
    res.status(200).json(member);
  } catch (error) {
    console.log(error);
    res.status(404).json(error);
  }
};

const Me = async (req, res) => {
  const { userId } = req.user;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const user = await User.findById(userId).select("-password");
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  res.status(200).json({ user });
};

const friendList = async (req, res) => {
  const { userId } = req.user;
  try {
    const rooms = await Room.find({
      $or: [{ userOneID: userId }, { userTwoID: userId }],
    });
    const friendIds = rooms.map((room) =>
      room.userOneID.toString() === userId ? room.userTwoID : room.userOneID,
    );
    const friends = await User.find({
      _id: { $in: friendIds },
    }).select("-password");

    res.status(200).json(friends);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Server Error" });
  }
};

const deleteRoom = async (req, res) => {
  const { roomId } = req.params;
  try {
    const deletedRoom = await Room.findByIdAndDelete(roomId);
    res.status(200).json(deletedRoom);
  } catch (error) {
    console.log(error);
    res.status(400).json(error);
  }
};

const blockuser = async (req, res) => {
  const { userId } = req.user;
  const { blockId } = req.params;
  try {
    if (blockId === userId) {
      return res.status(400).json({ message: "You cannot block yourself" });
    }
    const existingBlock = await Block.findOne({
      blockerId: userId,
      blockId: blockId,
    });
    if (existingBlock) {
      return res.status(400).json({ message: "User is already blocked" });
    }
    const blockedUser = await User.findById(blockId);
    if (!blockedUser) {
      return res.status(404).json({ message: "User not found" });
    }
    const blocked = await Block.create({
      blockerId: userId,
      blockId,
    });
    res.status(200).json({ message: "You Block This user " });
  } catch (error) {
    console.log(error);
  }
};

const unblockUser = async (req, res) => {
  const { userId } = req.user;
  const { blockId } = req.params;
  try {
    const existingBlock = await Block.findOne({
      blockerId: userId,
      blockId: blockId,
    });
    const beenblock = await Block.findOne({
      blockId: userId,
    });

    if (beenblock) {
      return res
        .status(403)
        .json({ message: "You have been block by this user" });
    }

    if (!existingBlock) {
      return res.status(400).json({ message: "User is not blocked" });
    }

    const unblocked = await Block.findOneAndDelete({
      blockerId: userId,
      blockId,
    });
    res.status(200).json({ message: "You Unblock This user " });
  } catch (error) {
    console.log(error);
  }
};

const blockList = async (req, res) => {
  const { userId } = req.user;
  try {
    const existingBlock = await Block.find({
      blockerId: userId,
    });
    if (!existingBlock) {
      res.status(404).json({ message: "NO Blocked User Found" });
    }
    res.status(200).json(existingBlock);
  } catch (error) {
    {
      console.log(error);
    }
  }
};

const addGroupMember = async (req, res) => {
  const { groupId } = req.body;
  const { userId } = req.body;

  try {
    const group = await Groups.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Check if the user is already a member of the group
    const isMember = group.member.some(
      (member) => member.userID.toString() === userId,
    );
    if (isMember) {
      return res.status(400).json({ message: "User is already a member" });
    }

    // Add the user to the group
    group.member.push({ userID: userId });
    await group.save();

    res.status(200).json({ message: "User added to the group", group });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  createRoom,
  findUser,
  findRooms,
  Me,
  createGroup,
  findGroups,
  friendList,
  GroupMemberUpdate,
  removeGroupMember,
  groupMember,
  deleteRoom,
  blockuser,
  unblockUser,
  blockList,
  addGroupMember,
};
