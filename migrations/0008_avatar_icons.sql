-- No emoji in the interface: people and groups pick one of the app's own line icons instead
-- (keys in packages/shared/src/avatar-icons.ts). An emoji saved before this change is kept in the column
-- but is not a valid key, so the app shows the initials until the person picks an icon.
ALTER TABLE users RENAME COLUMN avatar_emoji TO avatar_icon;
ALTER TABLE expense_groups RENAME COLUMN emoji TO icon;
