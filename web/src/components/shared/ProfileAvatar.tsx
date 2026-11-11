import { Avatar } from "@mui/material";
import { User } from "src/shared/types/user";

const ProfileAvatar = ({ user, size = 32 }: { user: User | null; size?: number }) => (
  <Avatar src={user?.picture || undefined} sx={{ width: size, height: size, borderRadius: 0 }} alt={user?.name?.givenName || ""}>
    {(user?.name?.givenName || user?.email || "?").slice(0, 1).toUpperCase()}
  </Avatar>
);

export default ProfileAvatar;
