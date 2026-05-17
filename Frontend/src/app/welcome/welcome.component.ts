import { Component, OnInit, OnDestroy, AfterViewInit, ElementRef, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { trigger, state, style, transition, animate, keyframes } from '@angular/animations';
import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

@Pipe({ name: 'safeHtml', standalone: true })
export class SafeHtmlPipe implements PipeTransform {
  constructor(private _sanitizer: DomSanitizer) {}

  transform(value: string): SafeHtml {
    return this._sanitizer.bypassSecurityTrustHtml(value);
  }
}

@Component({
  selector: 'app-welcome',
  templateUrl: './welcome.component.html',
  styleUrls: ['./welcome.component.css'],
  standalone: true,
  imports: [CommonModule, SafeHtmlPipe],
  animations: [
    trigger('fadeInUp', [
      state('in', style({ opacity: 1, transform: 'translateY(0)' })),
      transition('void => *', [
        style({ opacity: 0, transform: 'translateY(50px)' }),
        animate('0.6s ease-out')
      ])
    ]),
    trigger('slideIn', [
      transition(':enter', [
        style({ transform: 'translateX(-100%)' }),
        animate('0.5s ease-out', style({ transform: 'translateX(0%)' }))
      ])
    ]),
    trigger('scaleIn', [
      transition(':enter', [
        style({ transform: 'scale(0.8)', opacity: 0 }),
        animate('0.4s ease-out', style({ transform: 'scale(1)', opacity: 1 }))
      ])
    ]),
    trigger('counterAnimation', [
      transition('* => *', [
        animate('2s ease-out', keyframes([
          style({ transform: 'scale(1)' }),
          style({ transform: 'scale(1.1)' }),
          style({ transform: 'scale(1)' })
        ]))
      ])
    ])
  ]
})
export class WelcomeComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('heroSection', { static: false }) heroSection!: ElementRef;
  @ViewChild('statsSection', { static: false }) statsSection!: ElementRef;

  isLoading = true;
  headerScrolled = false;

  heroAnimationState = 'in';
  featuresAnimationState = 'in';
  statsAnimationState = 'in';

  stats = [
    { number: 0, target: 500, label: 'Installations', icon: 'fas fa-industry', suffix: '+' },
    { number: 0, target: 99, label: 'Disponibilité', icon: 'fas fa-chart-line', suffix: '%' },
    { number: 0, target: 24, label: 'Surveillance', icon: 'fas fa-clock', suffix: '/7' },
    { number: 0, target: 1200, label: 'Utilisateurs', icon: 'fas fa-users', suffix: '+' }
  ];

  features = [
    {
      icon: 'fas fa-chart-bar',
      color: 'linear-gradient(135deg, #1e69de, #07488e)',
      title: 'Analytics Avancés',
      description: 'Tableaux de bord interactifs avec visualisation en temps réel des données énergétiques et analyses prédictives pour optimiser les performances.'
    },
    {
      icon: 'fas fa-eye',
      color: 'linear-gradient(135deg, #07488e, #1e69de)',
      title: 'Monitoring Intelligent',
      description: 'Surveillance automatisée avec détection d\'anomalies, notifications instantanées et maintenance prédictive pour une fiabilité maximale.'
    },
    {
      icon: 'fas fa-cogs',
      color: 'linear-gradient(135deg, #1e69de, #07488e)',
      title: 'Contrôle Centralisé',
      description: 'Interface unifiée pour la gestion complète des installations énergétiques avec contrôle à distance et automatisation des processus.'
    }
  ];

  currentUser = {
    name: 'Utilisateur',
    avatar: 'assets/images/default-avatar.png',
    isLoggedIn: false
  };

  private scrollListener!: () => void;

  constructor(private router: Router) {}

  ngOnInit(): void {
    console.log('currentUser:', this.currentUser);
    this.initializeComponent();
    this.setupScrollListener();
  }

  ngAfterViewInit(): void {
    this.startCounterAnimations();
  }

  ngOnDestroy(): void {
    if (this.scrollListener) {
      window.removeEventListener('scroll', this.scrollListener);
    }
  }

  private initializeComponent(): void {
    setTimeout(() => {
      this.isLoading = false;
    }, 1500);
  }

  private setupScrollListener(): void {
    this.scrollListener = () => {
      this.headerScrolled = window.scrollY > 100;
      this.handleParallaxEffect();
    };
    window.addEventListener('scroll', this.scrollListener);
  }

  private handleParallaxEffect(): void {
    if (this.heroSection) {
      const scrolled = window.pageYOffset;
      const heroBackground = this.heroSection.nativeElement.querySelector('.hero-bg');
      if (heroBackground) {
        heroBackground.style.transform = `translateY(${scrolled * 0.5}px)`;
      }
    }
  }

  private startCounterAnimations(): void {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          this.animateCounters();
          observer.disconnect();
        }
      });
    }, { threshold: 0.5 });

    if (this.statsSection) {
      observer.observe(this.statsSection.nativeElement);
    }
  }

  private animateCounters(): void {
    this.stats.forEach((stat, index) => {
      this.animateCounter(stat, index);
    });
  }

  private animateCounter(stat: any, index: number): void {
    const duration = 2000;
    const increment = stat.target / (duration / 16);
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= stat.target) {
        current = stat.target;
        clearInterval(timer);
      }
      this.stats[index].number = Math.floor(current);
    }, 16);
  }

  navigateToLogin(): void {
    this.router.navigate(['/login']);
  }

  navigateToDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  navigateToSection(section: string): void {
    const element = document.getElementById(section);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  onUserProfileClick(): void {
    if (this.currentUser.isLoggedIn) {
      this.showUserMenu();
    } else {
      this.navigateToLogin();
    }
  }

  private showUserMenu(): void {
    console.log('Show user menu');
  }

  onFeatureCardClick(feature: any): void {
    console.log('Feature clicked:', feature.title);
  }

  trackByIndex(index: number): number {
    return index;
  }

  onGetStarted(): void {
    if (this.currentUser.isLoggedIn) {
      this.navigateToDashboard();
    } else {
      this.navigateToLogin();
    }
  }
}