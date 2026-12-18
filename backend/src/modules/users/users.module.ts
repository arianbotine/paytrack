import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController, AdminUsersController } from './users.controller';
import { InviteCodesService } from './invite-codes.service';
import {
  AdminInviteCodesController,
  UserInviteCodesController,
} from './invite-codes.controller';

@Module({
  controllers: [
    UserInviteCodesController,
    UsersController,
    AdminUsersController,
    AdminInviteCodesController,
  ],
  providers: [UsersService, InviteCodesService],
  exports: [UsersService, InviteCodesService],
})
export class UsersModule {}
