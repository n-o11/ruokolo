import {test,expect} from '@playwright/test';
for(const width of [360,390,1440])test('final UX at '+width,async({page})=>{
 await page.setViewportSize({width,height:width===1440?1000:900});await page.emulateMedia({colorScheme:width===360?'dark':'light'});
 const nav=(name:string)=>page.getByRole('navigation').getByRole('link',{name,exact:true}).click();
 const shot=async(name:string)=>{if(process.env.CAPTURE_FINAL_UX)await page.screenshot({path:'test-results/final-ux/'+name+'.png',fullPage:true});};
 await page.goto('./');await page.getByRole('button',{name:'Daily Life & Social Contact',exact:true}).click();await page.getByRole('button',{name:'Environmental Factors',exact:true}).click();await page.getByRole('button',{name:'Get started',exact:true}).click();
 await nav('Insights');await expect(page.getByRole('button',{name:'Patterns',exact:true})).toHaveAttribute('aria-pressed','true');await expect(page.getByRole('region',{name:'Fictional example',exact:true})).toBeVisible();if(width===360)await shot('patterns');
 await nav('Today');
 for(const [name,value] of [['Energy level','High'],['Mood','Good'],['Stress level','Low']]){const row=page.getByRole('article',{name,exact:true});await row.getByRole('button',{name:value,exact:true}).click();await expect(row.getByRole('button',{name:value,exact:true})).toHaveAttribute('aria-pressed','true');}
 const symptom=await page.getByRole('article',{name:'Headache',exact:true}).boundingBox();const rating=await page.getByRole('article',{name:'Energy level',exact:true}).boundingBox();expect(symptom!.y+symptom!.height).toBeLessThanOrEqual(rating!.y);
 await page.getByRole('button',{name:'No symptoms today',exact:true}).click();await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByRole('article',{name:'Headache',exact:true})).toHaveAttribute('data-observation','missing');
 if(width===390)await shot('mobile-today');
 await page.getByRole('article',{name:'Social interaction',exact:true}).locator('.tile-name').click();const sheet=page.getByRole('dialog');await expect(sheet.getByText('Daily check-in',{exact:true})).toHaveCount(0);await expect(sheet.locator('fieldset')).toHaveCount(0);
 await sheet.getByLabel('Phone',{exact:true}).check();await sheet.getByLabel('Text / chat',{exact:true}).check();await sheet.getByLabel('Voluntary',{exact:true}).check();
 page.once('dialog',d=>d.dismiss());await page.keyboard.press('Escape');await expect(sheet).toBeVisible();if(width===390)await shot('social-contact');await sheet.getByRole('button',{name:'Save',exact:true}).click();await expect(sheet).toHaveCount(0);
 await nav('Insights');await page.getByRole('button',{name:'Overview',exact:true}).click();await expect(page.getByRole('article',{name:'Social interaction',exact:true})).toHaveCount(1);await expect(page.getByRole('article',{name:'Phone contact',exact:true})).toHaveCount(0);await expect(page.getByRole('article',{name:'Weather',exact:true})).toHaveCount(0);if(width===1440)await shot('overview');
 await nav('Calendar');await expect(page.getByRole('group',{name:'Calendar month',exact:true})).toBeVisible();await expect(page.getByRole('option',{name:'Phone contact',exact:true})).toHaveCount(0);await expect(page.getByText(/Reviewed/)).toHaveCount(0);if(width===390)await shot('calendar');
 if(width===1440){await nav('Settings');await page.getByLabel('Language',{exact:true}).selectOption('de');await page.getByLabel('Darstellung',{exact:true}).selectOption('dark');await nav('Heute');await expect(page.getByRole('article',{name:'Energie',exact:true}).getByRole('button',{name:'Hoch',exact:true})).toHaveAttribute('aria-pressed','true');await shot('desktop-today');}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
});
