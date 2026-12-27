import {
  Controller,
  Post,
  Body,
  Get,
  HttpCode,
  HttpStatus,
  Res,
  Req,
  HttpException,
  ForbiddenException,
} from '@nestjs/common';
import { Response, Request } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { FederatedAuthService } from './federated-auth.service';
import { GoogleIdentityAdapter } from './providers/google-identity.adapter';
import {
  LoginDto,
  RegisterDto,
  InspectInviteCodeDto,
  InspectInviteCodeResponseDto,
  RedeemInviteCodeDto,
  AuthResponseDto,
  SelectOrganizationDto,
  GoogleLoginDto,
} from './dto/auth.dto';
import {
  Public,
  CurrentUser,
  SkipOrganizationCheck,
} from '../../shared/decorators';
import {
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  parseCorsOrigins,
} from '../../shared/utils';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly federatedAuthService: FederatedAuthService,
    private readonly googleIdentityAdapter: GoogleIdentityAdapter
  ) {}

  @Public()
  @SkipOrganizationCheck()
  @Post('login')
  @Throttle({
    default: {
      limit: process.env.NODE_ENV === 'test' ? 1000 : 5,
      ttl: 60000,
    },
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login do usuário' })
  @ApiResponse({
    status: 200,
    description: 'Login realizado com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas' })
  @ApiResponse({
    status: 429,
    description: 'Muitas tentativas. Tente novamente mais tarde.',
  })
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.authService.login(loginDto);
    setRefreshTokenCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @SkipOrganizationCheck()
  @Post('register')
  @Throttle({
    default: {
      limit: process.env.NODE_ENV === 'test' ? 1000 : 5,
      ttl: 60000,
    },
  })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastro próprio de usuário na aplicação web' })
  @ApiResponse({
    status: 201,
    description: 'Conta criada e autenticada com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 409, description: 'Este e-mail já está em uso' })
  @ApiResponse({
    status: 429,
    description: 'Muitas tentativas. Tente novamente mais tarde.',
  })
  async register(
    @Body() registerDto: RegisterDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.authService.register(registerDto);
    setRefreshTokenCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Post('select-organization')
  @ApiBearerAuth()
  @SkipOrganizationCheck()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Selecionar organização ativa' })
  @ApiResponse({
    status: 200,
    description: 'Organização selecionada com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Organização não disponível' })
  async selectOrganization(
    @CurrentUser('sub') userId: string,
    @Body() dto: SelectOrganizationDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.authService.selectOrganization(userId, dto);
    setRefreshTokenCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Post('inspect-invite-code')
  @ApiBearerAuth()
  @SkipOrganizationCheck()
  @Throttle({
    default: {
      limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
      ttl: 60000,
    },
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Validar código de acesso sem consumi-lo e informar sua finalidade',
  })
  @ApiResponse({
    status: 200,
    description: 'Código válido',
    type: InspectInviteCodeResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Código de acesso inválido, expirado ou já utilizado',
  })
  @ApiResponse({
    status: 429,
    description: 'Muitas tentativas. Tente novamente mais tarde.',
  })
  async inspectInviteCode(@Body() dto: InspectInviteCodeDto) {
    return this.authService.inspectInviteCode(dto);
  }

  @Post('redeem-invite-code')
  @ApiBearerAuth()
  @SkipOrganizationCheck()
  @Throttle({
    default: {
      limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
      ttl: 60000,
    },
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Resgatar código de acesso e ingressar na organização',
  })
  @ApiResponse({
    status: 200,
    description: 'Código resgatado e organização selecionada com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Código de acesso inválido, expirado ou já utilizado',
  })
  @ApiResponse({
    status: 409,
    description: 'Você já faz parte desta organização',
  })
  @ApiResponse({
    status: 429,
    description: 'Muitas tentativas. Tente novamente mais tarde.',
  })
  async redeemInviteCode(
    @CurrentUser('sub') userId: string,
    @Body() dto: RedeemInviteCodeDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.authService.redeemInviteCode(userId, dto);
    setRefreshTokenCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @SkipOrganizationCheck()
  @Post('refresh')
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 refresh attempts per minute
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar tokens' })
  @ApiResponse({
    status: 200,
    description: 'Tokens renovados com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Token inválido ou expirado' })
  @ApiResponse({
    status: 429,
    description: 'Muitas tentativas. Tente novamente mais tarde.',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    this.validateRefreshOrigin(req);

    let refreshToken = req.cookies?.['refreshToken'];

    // For tests, also accept refresh token in Authorization header
    if (!refreshToken && process.env.NODE_ENV === 'test') {
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        refreshToken = authHeader.substring(7);
      }
    }

    if (!refreshToken) {
      throw new HttpException(
        'Refresh token não encontrado',
        HttpStatus.UNAUTHORIZED
      );
    }

    try {
      const result = await this.authService.refreshTokens(refreshToken);
      setRefreshTokenCookie(res, result.refreshToken);
      return { user: result.user, accessToken: result.accessToken };
    } catch (error) {
      clearRefreshTokenCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @ApiBearerAuth()
  @SkipOrganizationCheck()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout do usuário' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const refreshToken = req.cookies?.['refreshToken'] as string | undefined;
    await this.authService.revokeRefreshToken(refreshToken);
    clearRefreshTokenCookie(res);
    return { message: 'Logout realizado com sucesso' };
  }

  @Get('me')
  @ApiBearerAuth()
  @SkipOrganizationCheck()
  @ApiOperation({ summary: 'Obter perfil do usuário logado' })
  @ApiResponse({ status: 200, description: 'Perfil do usuário' })
  @ApiResponse({ status: 401, description: 'Não autorizado' })
  async getProfile(@CurrentUser('sub') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Public()
  @SkipOrganizationCheck()
  @Post('google')
  @Throttle({
    default: {
      limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
      ttl: 60000,
    },
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Autenticar usuário via Google Identity Services (GIS)',
  })
  @ApiResponse({
    status: 200,
    description: 'Login com Google realizado com sucesso',
    type: AuthResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Payload inválido',
  })
  @ApiResponse({
    status: 401,
    description: 'Token do Google inválido, expirado ou conta inativa',
  })
  async loginWithGoogle(
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const identity = await this.googleIdentityAdapter.verifyIdToken(
      dto.idToken
    );
    const result = await this.federatedAuthService.authenticate(identity);
    setRefreshTokenCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken };
  }

  private validateRefreshOrigin(req: Request): void {
    const origin = req.headers.origin;
    if (!origin || process.env.NODE_ENV !== 'production') {
      return;
    }

    const allowedOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);
    if (!allowedOrigins.includes(origin)) {
      throw new ForbiddenException('Origem não autorizada');
    }
  }
}
