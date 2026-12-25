const express = require("express");
const cors = require("cors");
const app = express();
const mongoose = require("mongoose");
const dotenv = require("dotenv");
dotenv.config();
app.use(cors({
  origin:[ "http://localhost:5173", "http://localhost:5174","http://localhost:4173","https://chatter-green.vercel.app/" ],
  credentials: true
}));
const PORT = process.env.PORT;
const http = require("http");
const { Server } = require("socket.io");
const { Socket } = require("dgram");

const cookieParser = require("cookie-parser");

app.use(cookieParser());
app.use(express.json());

const S_LRoute = require("./routes/S&LRoute");
const roomRoute = require("./routes/roomRoute");
const mRoute = require("./routes/mRoutes");
const authMiddleWare = require("./middleWare/httpAuth");
const socketAuth = require("./middleWare/socketIoAuth");
const mongoDbUrl = process.env.DataBase_URL;


app.use("/api", S_LRoute);
app.use(authMiddleWare); // Apply the auth middleware to all routes below this line
app.use("/api", roomRoute);
app.use("/api", mRoute);


const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin:[ "http://localhost:5173", "http://localhost:5174", "http://localhost:4173","https://chatter-green.vercel.app/"],
    methods: ["GET", "POST"],
    credentials: true,
  },
});

io.use(socketAuth);

const array = [1, 34, 5, 5, 6];
require("./socket/socket")(io);

async function start() {
  try {
    await mongoose.connect(mongoDbUrl);
    await server.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.log(error);
  }
}

start();
