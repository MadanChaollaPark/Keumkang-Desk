using System.Buffers.Binary;
using System.IO.Compression;

namespace KeumkangDesk;

// A damaged archive can still contain syntactically valid SQL, for example
// when one digit in a payment changes. Check the full payload before preview.
internal sealed class ArchivePayload : Stream
{
    readonly Stream input;
    readonly long expectedLength;
    readonly uint expectedCrc;
    readonly string? problem;
    long length;
    uint crc=uint.MaxValue;
    static readonly uint[] Table=BuildTable();
    static uint[] BuildTable(){
        var table=new uint[256];
        for(uint i=0;i<table.Length;i++){
            uint n=i;
            for(int k=0;k<8;k++)n=(n&1)==0?n>>1:(n>>1)^0xedb88320u;
            table[i]=n;
        }
        return table;
    }
    public ArchivePayload(Stream input,Stream archive,ZipArchiveEntry? entry,string? problem=null)
    {
        this.input=input;this.problem=problem;
        if(entry!=null){
            expectedLength=entry.Length;
            expectedCrc=entry.Crc32;
        }else{
            // One compressed database per file. The final eight bytes hold
            // the uncompressed CRC-32 and length, both little endian.
            long at=archive.Position;
            archive.Position=archive.Length-8;
            Span<byte> footer=stackalloc byte[8];
            archive.ReadExactly(footer);archive.Position=at;
            expectedCrc=BinaryPrimitives.ReadUInt32LittleEndian(footer);
            expectedLength=BinaryPrimitives.ReadUInt32LittleEndian(footer[4..]);
        }
        if(expectedLength>Import.ArchiveLimit)throw new DeskError("압축을 푼 SQL이 512MB를 넘습니다.");
    }
    public override int Read(Span<byte> buffer){
        int n=input.Read(buffer);
        length+=n;
        if(length>expectedLength)throw Damaged();
        uint value=crc;
        foreach(byte b in buffer[..n])value=Table[(value^b)&0xff]^(value>>8);
        crc=value;
        return n;
    }
    DeskError Damaged()=>new(problem??"압축 백업의 크기 또는 검사값이 일치하지 않습니다. 원본에서 다시 복사한 단일 SQL 백업을 사용하세요.");
    public void Verify(){
        if(length!=expectedLength||~crc!=expectedCrc)throw Damaged();
    }
    public override int Read(byte[] buffer,int offset,int count)=>Read(buffer.AsSpan(offset,count));
    public override bool CanRead=>true;
    public override bool CanWrite=>false;
    public override bool CanSeek=>false;
    public override void Flush(){}
    public override long Length=>throw new NotSupportedException();
    public override long Position{get=>length;set=>throw new NotSupportedException();}
    public override void SetLength(long value)=>throw new NotSupportedException();
    public override long Seek(long offset,SeekOrigin origin)=>throw new NotSupportedException();
    public override void Write(byte[] buffer,int offset,int count)=>throw new NotSupportedException();
}
