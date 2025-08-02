import express from "express";
import dotenv from "dotenv";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";
import hubspotRoutes from "./routes/hubspot.routes.js";
import dropboxRoutes from "./routes/dropbox.routes.js";

const app = express();

app.use(express.json());

const allowedOrigins = [
  "http://localhost:5173", // dev frontend
  "https://my-app-657f97.netlify.app", // production
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

const PORT = 3000;
dotenv.config();

app.use(cookieParser(process.env.SECRET_KEY || "your-very-secret-key"));

// Routes
app.use("/auth", authRoutes);
app.use("/", hubspotRoutes);
app.use("/dropbox", dropboxRoutes);

app.get("/", (req, res) => {
  res.send("App installed successfully! Welcome to the homepage.");
});

const mongoURI = process.env.MONGODB_URI;
mongoose
  .connect(mongoURI)
  .then(() => console.log("Connected DB successfully!"))
  .catch((err) => console.error("MongoDB connection error:", err));

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
