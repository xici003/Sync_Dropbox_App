import jwt from "jsonwebtoken";
import User from "../models/userModel.js";

export const isAuthenticated = async (req, res, next) => {
  try {
    const token = req.cookies.token;
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }
    // verify the token
    const decode = jwt.verify(token, process.env.JWT_SECRET);
    // check is decoding was successfully
    if (!decode) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    // Lấy user từ database
    const user = await User.findById(decode.userId).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }
    req.id = decode.userId;
    req.user = user;
    next();
  } catch (error) {
    console.log("Error from isAuthenticated middleware: ", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
