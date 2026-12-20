import { UserComponent } from './components/user/user.component';
import { Routes } from '@angular/router';
import { HomeComponent } from './components/home/home.component'; 
import { CoOpComponent } from './components/co-op/co-op.component';
import { TournamentFinderComponent } from './components/tournament-finder/tournament-finder.component';
import { UserRegisterComponent } from './components/user/user-register/user-register.component';
import { UserLoginComponent } from './components/user/user-login/user-login.component';
import { LeagueRegisterComponent } from './components/leaderboard/league-register/league-register.component';
import { matchTvAdmin } from './shared/tv-admin-route';

export const routes: Routes = [
  { path: 'watch-guide/preview', title: 'TV_FGC — Design Preview | BattleLedger', loadComponent: () => import('./components/watch-guide/watch-guide.component').then(m => m.WatchGuideComponent) },
  { path: 'watch-guide/popout/:gameId', title: 'TV_FGC Player | BattleLedger', data: { playerOnly: true }, loadComponent: () => import('./components/watch-guide/channel-guide.component').then(m => m.ChannelGuideComponent) },
  { path: 'watch-guide', title: 'TV_FGC | BattleLedger', loadComponent: () => import('./components/watch-guide/channel-guide.component').then(m => m.ChannelGuideComponent) },
  { path: 'admin/vip-sources', loadComponent: () => import('./components/vip-admin/vip-admin.component').then(m => m.VipAdminComponent) },
  {
    path: 'admin/tv-fgc', title: 'TV_FGC Admin | BattleLedger',
    canMatch: [matchTvAdmin],
    loadComponent: () => import('./components/tv-admin/tv-admin.component').then(m => m.TvAdminComponent)
  },
  { path: 'leaderboards/:leagueId/register', component: LeagueRegisterComponent },
  { path: 'leaderboards/:leagueId', loadComponent: () => import('./components/leaderboard/league-details/league-details.component').then(m => m.LeagueDetailsComponent) },
  { path: 'leaderboards', loadComponent: () => import('./components/leaderboard/leaderboard.component').then(m => m.LeaderboardComponent) },
  { path: 'tournament-finder', component: TournamentFinderComponent },
  { path: 'feeds', loadComponent: () => import('./components/feeds/feeds.component').then(m => m.FeedsComponent) },
  { path: 'feeds/admin', loadComponent: () => import('./components/feeds/admin/feed-admin.component').then(m => m.FeedAdminComponent) },
  { path: 'bracket-runner/imports', loadComponent: () => import('./components/bracket-runner/legacy-bracket-runner.component').then(m => m.LegacyBracketRunnerComponent) },
  { path: 'bracket-runner/:watchId', loadComponent: () => import('./components/bracket-runner/bracket-runner.component').then(m => m.BracketRunnerComponent) },
  { path: 'bracket-runner', loadComponent: () => import('./components/bracket-runner/bracket-runner.component').then(m => m.BracketRunnerComponent) },
  { path: 'co-op', component: CoOpComponent },
  { path: 'account', component: UserComponent },
  { path: 'user-register', component: UserRegisterComponent },
  { path: 'user-login', component: UserLoginComponent },
  { path: '', component: HomeComponent },
  { path: '**', redirectTo: '' }
];
