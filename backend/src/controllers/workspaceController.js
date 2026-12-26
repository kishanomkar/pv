// const User = require("../models/User");
const Workspace = require("../models/Workspace");

const generateWorkspaceCode = require("../utils/generateWorkspaceCode");


// ==========================================
// CREATE WORKSPACE
// ==========================================

const createWorkspace = async (req, res) => {

  try {

    const { name } = req.body;


    if (!name) {

      return res.status(400).json({
        message: "Workspace name is required",
      });

    }


    let code;
    let existingWorkspace;


    do {

      code = generateWorkspaceCode();

      existingWorkspace =
        await Workspace.findOne({
          code,
        });

    } while (existingWorkspace);


    const workspace =
      await Workspace.create({

        name,

        code,

        ownerId: req.userId,

        members: [
          req.userId,
        ],

      });


    return res.status(201).json({

      message:
        "Workspace created Successfully",

      workspace: {

        id: workspace._id,

        name: workspace.name,

        code: workspace.code,

        ownerId:
          workspace.ownerId,

        members:
          workspace.members,

        status:
          workspace.status,

      },

    });

  } catch (error) {

    console.error(
      "Create Workspace error:",
      error
    );


    return res.status(500).json({

      message:
        "Server error while creating workspace",

    });

  }

};


// ==========================================
// JOIN WORKSPACE
// ==========================================

const joinWorkspace = async (req, res) => {

  try {

    const { code } = req.body;


    if (!code) {

      return res.status(400).json({

        message:
          "Workspace code is required",

      });

    }


    const normalizedCode =
      code.trim().toUpperCase();


    const workspace =
      await Workspace.findOne({

        code: normalizedCode,

        status: "active",

      });


    if (!workspace) {

      return res.status(404).json({

        message:
          "Workspace not found",

      });

    }


    const alreadyMember =
      workspace.members.some(

        (memberId) =>
          memberId.toString() ===
          req.userId.toString()

      );


    if (alreadyMember) {

      return res.status(400).json({

        message:
          "You are already a member of this workspace",

      });

    }


    workspace.members.push(
      req.userId
    );


    await workspace.save();


    return res.status(200).json({

      message:
        "Joined workspace successfully",

      workspace: {

        id: workspace._id,

        name: workspace.name,

        code: workspace.code,

        ownerId:
          workspace.ownerId,

        members:
          workspace.members,

        status:
          workspace.status,

      },

    });

  } catch (error) {

    console.error(
      "Join workspace error:",
      error
    );


    return res.status(500).json({

      message:
        "Server error while joining workspace",

    });

  }

};


// ==========================================
// GET WORKSPACE
// ==========================================

const getWorkspace = async (req, res) => {

  try {

    const { id } =
      req.params;


    const workspace =
      await Workspace.findById(id)

        .populate(
          "members",
          "name email"
        )

        .populate(
          "ownerId",
          "name email"
        );


    if (!workspace) {

      return res.status(404).json({

        message:
          "Workspace not found",

      });

    }


    const isMember =
      workspace.members.some(

        (member) =>
          member._id.toString() ===
          req.userId.toString()

      );


    if (!isMember) {

      return res.status(403).json({

        message:
          "You are not a member of this workspace",

      });

    }


    return res.status(200).json({

      workspace,

    });

  } catch (error) {

    console.error(
      "Get workspace error:",
      error
    );


    return res.status(500).json({

      message:
        "Server error while getting workspace",

    });

  }

};


// ==========================================
// LEAVE WORKSPACE
// ==========================================

const leaveWorkspace = async (req, res) => {

  try {

    const { id } = req.params;


    const workspace =
      await Workspace.findById(id);


    if (!workspace) {

      return res.status(404).json({
        message: "Workspace not found",
      });

    }


    // --------------------------------------
    // Check membership
    // --------------------------------------

    const memberIndex =
      workspace.members.findIndex(
        (memberId) =>
          memberId.toString() ===
          req.userId.toString()
      );


    if (memberIndex === -1) {

      return res.status(400).json({
        message:
          "You are not a member of this workspace.",
      });

    }


    // --------------------------------------
    // Check if current user is owner
    // --------------------------------------

    const isOwner =
      workspace.ownerId.toString() ===
      req.userId.toString();


    // --------------------------------------
    // NORMAL MEMBER LEAVING
    // --------------------------------------

    if (!isOwner) {

      workspace.members.splice(
        memberIndex,
        1
      );


      await workspace.save();


      return res.status(200).json({

        message:
          "Left workspace successfully",

      });

    }


    // --------------------------------------
    // OWNER LEAVING
    // --------------------------------------

    const remainingMembers =
      workspace.members.filter(
        (memberId) =>
          memberId.toString() !==
          req.userId.toString()
      );


    // --------------------------------------
    // Other members exist
    // --------------------------------------

    if (remainingMembers.length > 0) {

      // Remove old owner
      workspace.members =
        remainingMembers;


      // First remaining member
      // becomes the new owner
      workspace.ownerId =
        remainingMembers[0];


      await workspace.save();


      console.log(
        `👑 Ownership transferred from ${req.userId} to ${remainingMembers[0]}`
      );


      return res.status(200).json({

        message:
          "Left workspace successfully. Ownership transferred to another member.",

        newOwner:
          remainingMembers[0],

      });

    }


    // --------------------------------------
    // Owner is the ONLY member
    // --------------------------------------

    /*
      We cannot set ownerId to null because
      Workspace schema requires ownerId.

      Therefore the workspace remains owned
      by the current user.
    */

    return res.status(400).json({

      message:
        "You are the only member of this workspace. Add another member before leaving.",

    });

  } catch (error) {

    console.error(
      "================================"
    );

    console.error(
      "LEAVE WORKSPACE ERROR"
    );

    console.error(error);

    console.error(
      "================================"
    );


    return res.status(500).json({

      message:
        "Server error while leaving workspace",

      error:
        error.message,

    });

  }

};


// ==========================================
// GET MY WORKSPACES
// ==========================================

const getMyWorkspaces = async (req, res) => {
  try {

    console.log("================================");
    console.log("GET MY WORKSPACES");
    console.log("User ID:", req.userId);
    console.log("================================");


    const workspaces = await Workspace.find({
      members: req.userId,
      status: "active",
    })
      .select(
        "name code ownerId members status createdAt"
      )
      .sort({
        createdAt: -1,
      });


    console.log(
      "Workspaces found:",
      workspaces.length
    );


    const formattedWorkspaces =
      workspaces.map((workspace) => {

        const isOwner =
          workspace.ownerId &&
          workspace.ownerId.toString() ===
            req.userId.toString();


        return {
          id: workspace._id,

          name: workspace.name,

          code: workspace.code,

          ownerId:
            workspace.ownerId,

          memberCount:
            workspace.members.length,

          isOwner,

          status:
            workspace.status,
        };

      });


    const ownedCount =
      formattedWorkspaces.filter(
        (workspace) =>
          workspace.isOwner === true
      ).length;


    console.log(
      "Formatted workspaces:",
      formattedWorkspaces
    );


    return res.status(200).json({

      workspaces:
        formattedWorkspaces,

      totalWorkspaces:
        formattedWorkspaces.length,

      ownedWorkspaces:
        ownedCount,

    });

  } catch (error) {

    console.error(
      "================================"
    );

    console.error(
      "GET MY WORKSPACES ERROR"
    );

    console.error(
      error
    );

    console.error(
      "MESSAGE:",
      error.message
    );

    console.error(
      "STACK:",
      error.stack
    );

    console.error(
      "================================"
    );


    return res.status(500).json({

      message:
        "Server error while getting workspaces",

      error:
        error.message,

    });

  }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

  createWorkspace,

  joinWorkspace,

  getWorkspace,

  leaveWorkspace,

  getMyWorkspaces

};