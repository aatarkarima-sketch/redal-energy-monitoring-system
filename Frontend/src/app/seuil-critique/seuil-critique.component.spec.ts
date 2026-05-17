import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SeuilCritiqueComponent } from './seuil-critique.component';

describe('SeuilCritiqueComponent', () => {
  let component: SeuilCritiqueComponent;
  let fixture: ComponentFixture<SeuilCritiqueComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SeuilCritiqueComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SeuilCritiqueComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
