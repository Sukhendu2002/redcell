import {connect} from './node-client.mjs';const p=connect('./redcell');await p.goto('http://127.0.0.1:8123/react.html');
for(let i=0;i<50;i++){await p.fill('#t','todo '+i);await p.click('button')}
await new Promise(r=>setTimeout(r,50));console.log('react todos',await p.evaluate("[document.querySelectorAll('li').length,document.querySelector('li:last-child').textContent,t.value]"));await p.close()
