#include <main.h>
//definición de pines usados por DISPLAY
#define LCD_DB4   PIN_B4
#define LCD_DB5   PIN_B5
#define LCD_DB6   PIN_B6
#define LCD_DB7   PIN_B7
#define LCD_RS    PIN_B1
#define LCD_RW    PIN_A5
#define LCD_E     PIN_B0
#include "flex_lcd.c"
//definiciones de los pines usados por el teclado, el PWM y la frecuencia de salida
#define UP PIN_A0
#define DN PIN_A1
#define SELEC PIN_A3
#define ON_OFF PIN_A2
#define BUZZER PIN_A7
#define OSC PIN_B2
#define PWM PIN_B3
#define DUTYCICLE 316 //80% el DC incrementa cada 3.96, el 50% corresponde al valor 198 del DC 
//constantes
#define TMAX 240
#define FMAX 4
//variables del sistema
signed long tiempo=0;
unsigned char segundos=0;
signed char param=0;
signed char freq=0;
int1 f_on=0, f_display=0, f_reset_timer=0,f_buzzer=0;
unsigned char frecuencia[5]={5,10,50,100,142};
unsigned int div=0;
unsigned long miliseg=0;
//Funciones auxiliares
void display_initial(void);
void keyb(void);
void display(void);
void control(void);
void lcd_cls(void);
void gen_pulse(void);
//Función de interrupción del RTR
/*
Usamos el TIMER 1 como MOTOR del RTR: se desborda cada 524ms lo cual asigna la base de tiempo
para incrementar una variable DIV la cual permite incrementar las variables SEGUNDOS
*/
#int_TIMER1
void  TIMER1_isr(void)
{
   div++;
   f_buzzer=!f_buzzer;
   if(div>1)
   {
      div=0;
      f_display=1;
      segundos++;
      if(segundos>=tiempo)
      {
        f_on=0;
        set_pwm1_duty((int16)0);
        output_low(PWM); 
        f_reset_timer=1;
        f_buzzer=0;
        output_low(BUZZER);
      }
   }
 }



void main()
{
   setup_timer_1(T1_INTERNAL|T1_DIV_BY_8);      //524 ms overflow
   setup_timer_2(T2_DIV_BY_1,99,1);      //100 us overflow, 100 us interrupt
   setup_ccp1(CCP_PWM);
   set_pwm1_duty((int16)0);
   setup_comparator(NC_NC_NC_NC);
   enable_interrupts(INT_TIMER1);
   disable_interrupts(GLOBAL);
   delay_ms(100);
   lcd_init();
   delay_ms(100);
   display_initial();
   delay_ms(2000);
   lcd_cls();
   set_tris_a(0b00001111);
   output_a(0);
   display();
   while(TRUE)
   {
      keyb();  
      control();
   }

}
void display_initial(void)
{
   lcd_gotoxy(1,1);
   lcd_putc("FOTOBIOMODULADOR");
   lcd_gotoxy(1,2);
   lcd_putc("  VERSION 1.0   ");
}
void keyb(void)
{ 
   if(input(SELEC)==1)
   {
     param=param+1;
     if (param>1)param=0;
     display();
     delay_ms(10);
     while(input(SELEC)==1);
     delay_ms(10);
   }
   
   if(input(ON_OFF)==1)
   {
      f_on=!f_on;
      if(f_on==0)
      {
         disable_interrupts(GLOBAL);
      }
      else
      {
         enable_interrupts(GLOBAL);
         set_pwm1_duty((int16)DUTYCICLE);
      }
      delay_ms(10);
      display();
     delay_ms(10);
     while(input(ON_OFF)==1);
     delay_ms(10);
   }
   
   if(input(UP)==1)
   {
      if(param==0)
      {
         freq++;
         if(freq>FMAX)freq=FMAX;
      }
      else
      {
         tiempo++;
         if(tiempo>TMAX)tiempo=TMAX;    
      }
     display();
     delay_ms(10);
     while(input(UP)==1);
     delay_ms(10);
   }
   if(input(DN)==1)
   {
      if(param==0)
      {
         freq--;
         if(freq<0)freq=0;
      }
      else
      {
         tiempo--;
         if(tiempo<0)tiempo=0;    
      }
     display();
     delay_ms(10);
     while(input(DN)==1);
     delay_ms(10);
   }
}
void display(void)
{
   lcd_gotoxy(1,1);
   printf(lcd_putc,"FREQ:%03u",frecuencia[freq]);
   lcd_gotoxy(10,1);
   if(f_on==0)lcd_putc("OFF");
   else lcd_putc(" ON");
   lcd_gotoxy(1,2);
   printf(lcd_putc,"TIME:%03ld",tiempo);
   lcd_gotoxy(10,2);
   printf(lcd_putc,"T:%03d",segundos);
   if(param==0)
   {
      lcd_gotoxy(9,1);
      lcd_putc("<");
      lcd_gotoxy(9,2);
      lcd_putc(" ");
   }
   else
   {
      lcd_gotoxy(9,2);
      lcd_putc("<");
      lcd_gotoxy(9,1);
      lcd_putc(" ");
   }
   f_display=0;
}

void lcd_cls(void)
{
   lcd_gotoxy(1,1);
   lcd_putc("                    ");
   lcd_gotoxy(1,2);
   lcd_putc("                    ");
}

void control(void)
{
   if(f_on==0)
   {
      disable_interrupts(GLOBAL);
      set_pwm1_duty((int16)0);
      output_low(PWM); 
      output_low(OSC);
   }
   else
   {
      enable_interrupts(GLOBAL);
      gen_pulse();
   }
   delay_ms(1);
   miliseg++;
   if(f_display==1)display();
   if(f_reset_timer==1)
   {
      display();
      f_reset_timer=0;
      segundos=0;
   }
   if (f_buzzer==1)
   {
      output_high(BUZZER);
   }
   else
   {
      output_low(BUZZER);
   }
    
}
void gen_pulse(void)
{
   switch(frecuencia[freq])
   {
         case 5:
                output_high(OSC);
                delay_ms(100);
                output_low(OSC);
                delay_ms(100);
                break;
         case 10:
                output_high(OSC);
                delay_ms(50);
                output_low(OSC);
                delay_ms(50);
                break;
         case 50:
                output_high(OSC);
                delay_ms(10);
                output_low(OSC);
                delay_ms(10);
                break;
        case 100:
                output_high(OSC);
                delay_ms(5);
                output_low(OSC);
                delay_ms(5);
                break;
       case 142:
                output_high(OSC);
                delay_ms(3);
                output_low(OSC);
                delay_ms(3);
                break;
   }
}
