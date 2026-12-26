const isWorkspaceMember = (workspace, userId) => {
  if (!workspace || !Array.isArray(workspace.members) || !userId) {
    return false;
  }

  return workspace.members.some(
    (memberId) => memberId.toString() === userId.toString()
  );
};

const isFileShareable = (file, workspaceId, now = new Date()) => {
  if (!file || !workspaceId) {
    return false;
  }

  const fileWorkspaceId = file.workspaceId?.toString();
  const expiresAt = new Date(file.expiresAt);
  return (
    fileWorkspaceId === workspaceId.toString() &&
    Number.isFinite(expiresAt.getTime()) &&
    expiresAt > now
  );
};

module.exports = {
  isWorkspaceMember,
  isFileShareable,
};
