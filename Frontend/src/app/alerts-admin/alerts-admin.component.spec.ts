import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AlertsAdminComponent } from './alerts-admin.component';

describe('AlertsAdminComponent', () => {
  let component: AlertsAdminComponent;
  let fixture: ComponentFixture<AlertsAdminComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertsAdminComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AlertsAdminComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
