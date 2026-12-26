const bcrypt = require("bcryptjs")

const User = require("../models/User")

const generateToken = require("../utils/generateToken")

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name,email and password are required"
      })
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be atleast 6 characters long"
      })
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() })

    if (existingUser) {
      return res.status(400).json({
        message: "User with this email already exists"
      })
    }

    const passwordHash = await bcrypt.hash(password, 10)

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash
    })

    const token = generateToken(user._id)

    return res.status(201).json({
      message: "Registration Successfull",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.log("Registration Error", error)

    return res.status(500).json({
      message: "Server error during registration"
    })
  }
}


const login = async (req,res) =>{
    try {
        const {email,password} = req.body

        if(!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            })
        }

        const user = await User.findOne({
            email: email.toLowerCase()
        })

        if(!user) {
            return res.status(400).json({
                message: "Invalid email or password",
            })
        }

        const isPasswordValid = await bcrypt.compare(password, user.passwordHash)

        if(!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password"
            })
        }

        const token = generateToken(user._id)

        return res.status(200).json({
            message: "Login Successful",
            token,
            user:{
                id:user._id,
                name: user.name,
                email: user.email
            }
        })
    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
          message: "Server error during login",
        });
    }
}

const getMe = async(req,res) => {
    try {
        const user = await User.findById(req.userId).select("-passwordHash")

        if(!user){
            return res.status(404).json({
                message: "User not found"
            })
        }

        return res.status(200).json({
            user:{
                id: user._id,
                name: user.name,
                email: user.email
            }
        })
    } catch (error) {
        console.error("Get user error:", error);

        return res.status(500).json({
          message: "Server error",
        });
    }
}


module.exports = {
  register,
  login,
  getMe,
};