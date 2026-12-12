import {workbook,row} from './sheet-fixture.mjs';
export const headers=['','축원번호','이름','주소','작업자'];
export const address='가상의 절길 987',operator='작업자필드비공개';
export const list=workbook(row(1,headers)+row(2,['비','SE000042','연습가족',address,operator])
 +row(3,['','SE000043','.다른대표','시험로 2',operator])
 +row(4,['','SE000042','.연습대표',address,operator])
 +row(5,['','SE000043','연습가족','시험로 2',operator])
 +row(6,['','SE000044','대주미확인','주소3',operator]));
export const adults='구분,축원번호,이름,주소,입력일,작업자\r\n,SE000042,연습대표,'+address+',2024-09-08,'+operator+'\r\n';
export const sql="INSERT INTO sindo1(mcode,daeju,juso) VALUES ('SE000042','연습대표','테스트');\n"+
 "INSERT INTO sindo2(mcode,rcode,irum,handphone,ox) VALUES ('SE000042','01','연습대표','010-0000-1113','.'),('SE000042','02','연습가족','010-0000-1134','');";
