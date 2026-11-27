import { UserComponent } from './components/user/user.component';
import { Routes } from '@angular/router';
import { BracketRunnerComponent } from './components/bracket-runner/bracket-runner.component';
import { HomeComponent } from './components/home/home.component'; 
import { CoOpComponent } from './components/co-op/co-op.component';
import { TournamentFinderComponent } from './components/tournament-finder/tournament-finder.component';
import { UserRegisterComponent } from './components/user/user-register/user-register.component';
import { UserLoginComponent } from './components/user/user-login/user-login.component';
import { LeagueRegisterComponent } from './components/leaderboard/league-register/league-register.component';

export const routes: Routes = [
  { path: 'leaderboards/:leagueId/register', component: LeagueRegisterComponent },
  { path: 'leaderboards/:leagueId', loadComponent: () => import('./components/leaderboard/league-details/league-details.component').then(m => m.LeagueDetailsComponent) },
  { path: 'leaderboards', loadComponent: () => import('./components/leaderboard/leaderboard.component').then(m => m.LeaderboardComponent) },
  { path: 'tournament-finder', component: TournamentFinderComponent },
  { path: 'feeds', loadComponent: () => import('./components/feeds/feeds.component').then(m => m.FeedsComponent) },
  { path: 'feeds/admin', loadComponent: () => import('./components/feeds/admin/feed-admin.component').then(m => m.FeedAdminComponent) },
  { path: 'bracket-runner', component: BracketRunnerComponent },
  { path: 'co-op', component: CoOpComponent },
  { path: 'account', component: UserComponent },
  { path: 'user-register', component: UserRegisterComponent },
  { path: 'user-login', component: UserLoginComponent },
  { path: '', component: HomeComponent },
  { path: '**', redirectTo: '' }
];
