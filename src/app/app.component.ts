import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  arrowDown,
  arrowUp,
  chevronBack,
  chevronDown,
  chevronForward,
  close,
  contrastOutline,
  copyOutline,
  ellipsisVertical,
  eyeOffOutline,
  eyeOutline,
  home,
  list,
  informationCircleOutline,
  logOutOutline,
  people,
  pieChart,
  heart,
  refreshOutline,
  settings,
  shareOutline,
  trashOutline,
} from 'ionicons/icons';

import { InstallService } from './core/install.service';
import { ThemeService } from './core/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  constructor() {
    // Dibuat di awal supaya tema langsung diterapkan
    inject(ThemeService);
    // Tawaran pasang dari browser bisa datang sebelum Beranda selesai dimuat
    inject(InstallService);
    addIcons({
      add,
      arrowDown,
      arrowUp,
      chevronBack,
      chevronDown,
      chevronForward,
      close,
      contrastOutline,
      copyOutline,
      ellipsisVertical,
      eyeOffOutline,
      eyeOutline,
      home,
      list,
      informationCircleOutline,
      logOutOutline,
      people,
      pieChart,
      heart,
      refreshOutline,
      settings,
      shareOutline,
      trashOutline,
    });
  }
}
